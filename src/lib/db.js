import { supabase } from './supabaseClient.js';
import { LOCAL_MODE } from './config.js';
import { SITE_DEFAULTS } from './site.js';

export const LOCAL_PROFILES_KEY = 'apna_rishta_profiles_v2';
const LOCAL_PAGES_KEY = 'apna_rishta_pages_v1';

const read = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; }
};

export const readLocalProfiles = () => read(LOCAL_PROFILES_KEY, null);
export const writeLocalProfiles = (list) => {
  try { localStorage.setItem(LOCAL_PROFILES_KEY, JSON.stringify(list)); }
  catch {
    // browser storage is full: keep everything except very large photos
    const light = list.map((p) => ((p.photoUrl || '').length > 200000 ? { ...p, photoUrl: '' } : p));
    try { localStorage.setItem(LOCAL_PROFILES_KEY, JSON.stringify(light)); } catch {}
  }
};

<<<<<<< HEAD
// photos saved earlier with a direct bucket link are shown through the server too
const viaServer = (url) => String(url || '').replace(/^https:\/\/[^/]+\.backblazeb2\.com\/file\/[^/]+\/(profile-photos\/.+)$/, '/api/photo?f=$1');
const fromRow = (row) => ({ ...(row.data || {}), photoUrl: viaServer(row.data?.photoUrl), id: row.id, status: row.status, isDemo: row.is_demo });
=======
const fromRow = (row) => ({ ...(row.data || {}), id: row.id, status: row.status, isDemo: row.is_demo });
>>>>>>> 6480a62eba34c56bcd432876488f2e4ae467fb47

// Public list. Email and mobile are NOT part of it - they live in a private table.
export async function fetchProfiles() {
  if (LOCAL_MODE) return readLocalProfiles() || [];
  const { data, error } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
  if (error) { console.error('fetchProfiles failed:', error.message); return []; }
  return (data || []).map(fromRow);
}

// The signed-in member's own profile, including their private contact details
export async function fetchOwnProfile(userId) {
  const [{ data: row }, { data: contact }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase.from('member_private').select('email, mobile').eq('id', userId).maybeSingle(),
  ]);
  return row ? { ...fromRow(row), ...(contact || {}) } : null;
}

export async function upsertProfile(profile) {
  if (LOCAL_MODE) {
    const list = readLocalProfiles() || [];
    const exists = list.some((p) => p.id === profile.id);
    writeLocalProfiles(exists ? list.map((p) => (p.id === profile.id ? profile : p)) : [profile, ...list]);
    return profile;
  }
  const { password, email, mobile, role, id, status, isDemo, ...data } = profile;
  const own = await supabase.from('profiles').select('id').eq('id', String(id)).maybeSingle();
  const query = own.data
    ? supabase.from('profiles').update({ data }).eq('id', String(id))
    : supabase.from('profiles').insert({ id: String(id), data });
  const { data: row, error } = await query.select().single();
  if (error) { console.error('upsertProfile failed:', error.message); return null; }
  const contact = await supabase.from('member_private').upsert({ id: String(id), email, mobile });
  if (contact.error) { console.error('saving contact failed:', contact.error.message); return null; }
  return { ...fromRow(row), email, mobile };
}

// Page texts edited in the admin panel (live saving goes through /api/admin-profiles)
export async function fetchCustomPages() {
  if (LOCAL_MODE) return read(LOCAL_PAGES_KEY, {});
  const { data } = await supabase.from('custom_pages').select('data').eq('id', 'main').maybeSingle();
  return data?.data || {};
}
export const writeLocalPages = (pages) => { try { localStorage.setItem(LOCAL_PAGES_KEY, JSON.stringify(pages)); } catch {} };

// Contact details from the admin panel. Saved next to the page texts (public to read, server writes).
const LOCAL_SITE_KEY = 'apna_rishta_site_v1';
const mergeSite = (saved) => {
  const raw = saved && typeof saved === 'object' ? saved : {};
  return {
    ...SITE_DEFAULTS,
    ...raw,
    instagram: raw.instagram || (raw.showInstagram === undefined ? SITE_DEFAULTS.instagram : ''),
  };
};
export async function fetchSite() {
  if (LOCAL_MODE) return mergeSite(read(LOCAL_SITE_KEY, {}));
  const { data } = await supabase.from('custom_pages').select('data').eq('id', 'site').maybeSingle();
  return mergeSite(data?.data);
}
export const writeLocalSite = (site) => {
  try { localStorage.setItem(LOCAL_SITE_KEY, JSON.stringify(site)); return true; } catch { return false; }
};
