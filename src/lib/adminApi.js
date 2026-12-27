import { LOCAL_MODE } from './config.js';
import { localLogin, localReset, localUpdate } from './localAdmin.js';

const post = async (url, body) => {
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json();
    return res.ok ? data : { error: data.error || 'Request failed.' };
  } catch {
    return { error: 'The server could not be reached.' };
  }
};

export async function adminLogin(u, p) {
  return LOCAL_MODE ? localLogin(u, p) : post('/api/admin-auth', { action: 'login', u, p });
}
export async function adminResetWithRecoveryCode(u, r, n) {
  return LOCAL_MODE ? localReset(u, r, n) : post('/api/admin-auth', { action: 'resetWithRecoveryCode', u, r, n });
}
export async function adminUpdateCredentials(cur, newU, newP) {
  return LOCAL_MODE ? localUpdate(cur, newU, newP) : post('/api/admin-auth', { action: 'updateCredentials', cur, newU, newP });
}

// list / approve / block / unblock / delete / feature / savePages
export async function adminAction(token, action, extra = {}) {
  if (LOCAL_MODE) return { ok: true }; // local mode: the screen state is saved in the browser
  return post('/api/admin-profiles', { token, action, ...extra });
}
