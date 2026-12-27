import crypto from 'node:crypto';

// no built-in default: without a secret of your own, nobody gets an admin session
const secret = () => {
  const value = process.env.ADMIN_SESSION_SECRET || '';
  if (value.length < 16 || value.startsWith('change-this')) throw new Error('Set ADMIN_SESSION_SECRET (16+ characters).');
  return value;
};
const TOKEN_LIFETIME_MS = 12 * 60 * 60 * 1000; // 12 hours

export function signAdminToken(username) {
  const payload = Buffer.from(JSON.stringify({ u: username, exp: Date.now() + TOKEN_LIFETIME_MS })).toString('base64url');
  const sig = crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyAdminToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expectedSig = crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
  if (sig !== expectedSig) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}
