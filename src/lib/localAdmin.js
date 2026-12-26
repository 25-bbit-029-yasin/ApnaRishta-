// Admin login used only in local test mode (no Supabase keys). Live mode checks on the server.
export const CRED_KEY = 'apna_rishta_admin_cred_v2';
const DEFAULT_CRED = {"u":"scoreadmin","p":"d9ee8db24538342662717e6b3260c0e9fe8896365f949a19b1399bb40322c68d","r":"f59cf62df91564f214201f849eeab4f5275677d5d8509eb639afe49d06118265"};

// SHA-256 (also works on plain http, where crypto.subtle is not available)
function sha256(text) {
  const bytes = Array.from(new TextEncoder().encode(text));
  const bits = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(Math.floor(bits / 2 ** (8 * i)) & 255);
  const primes = [];
  for (let n = 2; primes.length < 64; n++) if (primes.every((p) => n % p)) primes.push(n);
  const frac = (x) => Math.floor((x % 1) * 2 ** 32) >>> 0;
  const K = primes.map((p) => frac(Math.cbrt(p)));
  const H = primes.slice(0, 8).map((p) => frac(Math.sqrt(p)));
  const rot = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < bytes.length; o += 64) {
    const w = [];
    for (let i = 0; i < 64; i++) {
      if (i < 16) w[i] = ((bytes[o + 4 * i] << 24) | (bytes[o + 4 * i + 1] << 16) | (bytes[o + 4 * i + 2] << 8) | bytes[o + 4 * i + 3]) >>> 0;
      else {
        const s0 = rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => { H[i] = (H[i] + v) >>> 0; });
  }
  return H.map((v) => v.toString(16).padStart(8, '0')).join('');
}
const hash = (v) => sha256('apna-rishta::' + v);

const readCred = () => {
  try { return JSON.parse(localStorage.getItem(CRED_KEY)) || DEFAULT_CRED; } catch { return DEFAULT_CRED; }
};
const saveCred = (c) => {
  try { localStorage.setItem(CRED_KEY, JSON.stringify(c)); localStorage.removeItem('apna_rishta_admin_pass'); return true; } catch { return false; }
};

export function localLogin(u, p) {
  const cred = readCred();
  return u.trim() === cred.u && hash(p) === cred.p ? { token: 'local' } : { error: 'Wrong username or password.' };
}
export function localReset(u, r, n) {
  const cred = readCred();
  if (u.trim() !== cred.u || hash(r.trim().toUpperCase()) !== cred.r) return { error: 'Username or recovery code is wrong.' };
  saveCred({ ...cred, p: hash(n) });
  return { ok: true };
}
export function localUpdate(cur, newU, newP) {
  const cred = readCred();
  if (hash(cur) !== cred.p) return { error: 'Current password is wrong.' };
  saveCred({ ...cred, u: newU.trim(), p: newP ? hash(newP) : cred.p });
  return { u: newU.trim() };
}
