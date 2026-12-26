import { supabase } from './supabaseClient.js';
import { LOCAL_MODE } from './config.js';
import { upsertProfile, fetchOwnProfile, readLocalProfiles, writeLocalProfiles } from './db.js';
import { uploadPhoto } from './storage.js';

const SESSION_KEY = 'apna_rishta_user_v2';
const digits = (v) => String(v || '').replace(/\D/g, '');
const samePhone = (a, b) => digits(b).length >= 7 && digits(a).endsWith(digits(b).slice(-9));
const newCode = () => String(Math.floor(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000)));
const CODE_LIFE = 10 * 60 * 1000;

// local test mode keeps the last code here; nothing is really e-mailed
let pending = null;
const makePending = (email, extra) => {
  pending = { email, code: newCode(), until: Date.now() + CODE_LIFE, ...extra };
  return pending.code;
};
const checkPending = (email, code) => pending && pending.email === email && pending.code === code.trim() && Date.now() < pending.until;

// without Supabase keys the codes cannot be e-mailed, so a public site must refuse instead of showing them
const notSetUp = () => LOCAL_MODE && !['localhost', '127.0.0.1'].includes(window.location.hostname);
const NOT_SET_UP = 'E-mail verification is not set up yet. Add the Supabase keys and redeploy.';

const isOffline = (error) => /fetch|network/i.test(error?.message || '');
const explain = (error) => (isOffline(error) ? 'server' : error.message);

// ---------- session ----------
export function setLocalSession(id) {
  try {
    sessionStorage.setItem(SESSION_KEY, id || '');
    if (id) localStorage.setItem(SESSION_KEY, id); else localStorage.removeItem(SESSION_KEY);
  } catch {}
}
export function readLocalSession() {
  try {
    const own = sessionStorage.getItem(SESSION_KEY);
    return own !== null ? own : localStorage.getItem(SESSION_KEY) || '';
  } catch { return ''; }
}

export async function logoutMember() {
  if (LOCAL_MODE) setLocalSession('');
  else await supabase.auth.signOut();
}

// ---------- register: 1) send code  2) verify code, create profile, sign out ----------
export async function startRegistration(form) {
  if (notSetUp()) return { error: NOT_SET_UP };
  const email = form.email.trim().toLowerCase();
  if (LOCAL_MODE) {
    if ((readLocalProfiles() || []).some((p) => (p.email || '').toLowerCase() === email)) return { error: 'exists' };
    return { code: makePending(email) };
  }
  const { password, photoUrl, ...profile } = form;
  const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { profile } } });
  if (error) return { error: /already/i.test(error.message) ? 'exists' : explain(error) };
  // Supabase hides existing accounts by returning a user without identities
  if (data.user && data.user.identities?.length === 0) return { error: 'exists' };
  if (data.session) {
    await supabase.auth.signOut();
    return { error: 'Turn on "Confirm email" in Supabase (Authentication > Providers > Email). See README-BACKEND.md.' };
  }
  return {};
}

export async function resendCode(email) {
  if (notSetUp()) return { error: NOT_SET_UP };
  const address = email.trim().toLowerCase();
  if (LOCAL_MODE) return { code: makePending(address) };
  const { error } = await supabase.auth.resend({ type: 'signup', email: address });
  return error ? { error: explain(error) } : {};
}

export async function verifyRegistration(form, code) {
  const email = form.email.trim().toLowerCase();
  if (LOCAL_MODE) {
    if (!checkPending(email, code)) return { error: 'code' };
    pending = null;
    const profile = { ...form, email, id: `ar-user-${Date.now()}`, role: 'user' };
    writeLocalProfiles([profile, ...(readLocalProfiles() || [])]);
    return { profile };
  }
  const { data, error } = await supabase.auth.verifyOtp({ email, token: code.trim(), type: 'signup' });
  if (error) return { error: isOffline(error) ? 'server' : 'code' };
  // confirming later from the login page: the profile is created at first login
  if (!form.firstName) { await supabase.auth.signOut(); return { profile: null }; }
  const { password, ...profile } = form;
  let photoUrl = '';
  let photoError = '';
  if (profile.photoUrl) {
    const up = await uploadPhoto(profile.photoUrl, profile.firstName || 'member');
    if (up.url) photoUrl = up.url; else photoError = up.error;
  }
  const saved = await upsertProfile({ ...profile, email, photoUrl, id: data.user.id });
  await supabase.auth.signOut();
  return saved ? { profile: saved, photoError } : { error: 'server' };
}

// ---------- login ----------
export async function loginMember(identifier, password) {
  const raw = identifier.trim().toLowerCase();
  if (LOCAL_MODE) {
    const matched = (readLocalProfiles() || []).find((p) => (p.email || '').toLowerCase() === raw || samePhone(p.mobile, identifier));
    if (!matched) return { error: 'noAccount' };
    if (matched.status === 'blocked') return { error: 'suspended' };
    if (matched.password && matched.password !== password) return { error: 'wrongPassword' };
    setLocalSession(matched.id);
    return { profile: matched };
  }

  if (raw.includes('@')) {
    const { error } = await supabase.auth.signInWithPassword({ email: raw, password });
    if (error) {
      if (/not confirmed/i.test(error.message)) return { error: 'unverified', email: raw };
      return { error: isOffline(error) ? 'server' : /invalid login/i.test(error.message) ? 'wrongPassword' : error.message };
    }
  } else {
    // phone numbers are private, so the server does this lookup
    try {
      const res = await fetch('/api/login-phone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: identifier, password }),
      });
      const body = await res.json();
      if (!res.ok) return { error: res.status === 401 ? 'wrongPassword' : body.error || 'server' };
      await supabase.auth.setSession(body);
    } catch {
      return { error: 'server' };
    }
  }

  const profile = await restoreProfile();
  if (!profile) { await supabase.auth.signOut(); return { error: 'noAccount' }; }
  if (profile.status === 'blocked') { await supabase.auth.signOut(); return { error: 'suspended' }; }
  return { profile };
}

// The signed-in member's profile (creates it if the e-mail was confirmed from the link)
export async function restoreProfile() {
  if (LOCAL_MODE) {
    const id = readLocalSession();
    return (id && (readLocalProfiles() || []).find((p) => p.id === id)) || null;
  }
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) return null;
  const existing = await fetchOwnProfile(user.id);
  if (existing) return existing;
  const saved = user.user_metadata?.profile;
  return saved ? upsertProfile({ ...saved, email: user.email, id: user.id }) : null;
}

// ---------- forgot password: a code is e-mailed, only the owner can reset ----------
export async function startReset(email) {
  if (notSetUp()) return { error: NOT_SET_UP };
  const address = email.trim().toLowerCase();
  if (LOCAL_MODE) {
    if (!(readLocalProfiles() || []).some((p) => (p.email || '').toLowerCase() === address)) return { error: 'noAccount' };
    return { code: makePending(address) };
  }
  const { error } = await supabase.auth.resetPasswordForEmail(address);
  return error ? { error: explain(error) } : {};
}

export async function finishReset(email, code, newPassword) {
  const address = email.trim().toLowerCase();
  if (LOCAL_MODE) {
    if (!checkPending(address, code)) return { error: 'code' };
    pending = null;
    writeLocalProfiles((readLocalProfiles() || []).map((p) => ((p.email || '').toLowerCase() === address ? { ...p, password: newPassword } : p)));
    return {};
  }
  const { error } = await supabase.auth.verifyOtp({ email: address, token: code.trim(), type: 'recovery' });
  if (error) return { error: isOffline(error) ? 'server' : 'code' };
  const update = await supabase.auth.updateUser({ password: newPassword });
  await supabase.auth.signOut();
  return update.error ? { error: explain(update.error) } : {};
}
