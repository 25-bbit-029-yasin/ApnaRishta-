import { supabase } from './supabaseClient.js';
import { LOCAL_MODE } from './config.js';
import { readLocalProfiles, writeLocalProfiles } from './db.js';

// deactivate, activate or delete the signed-in member's account
export async function accountAction(action, id, password) {
  if (LOCAL_MODE) {
    const list = readLocalProfiles() || [];
    const own = list.find((p) => p.id === id);
    if (action === 'delete') {
      if (own?.password && own.password !== password) return { error: 'wrongPassword' };
      writeLocalProfiles(list.filter((p) => p.id !== id));
    } else writeLocalProfiles(list.map((p) => (p.id === id ? { ...p, status: action === 'deactivate' ? 'deactivated' : 'approved' } : p)));
    return {};
  }
  try {
    const { data } = await supabase.auth.getSession();
    const res = await fetch('/api/account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token || ''}` },
      body: JSON.stringify({ action, password }),
    });
    const body = await res.json().catch(() => ({}));
    return res.ok ? {} : { error: body.error || `Server error (code ${res.status})` };
  } catch {
    return { error: 'No connection to the server.' };
  }
}
