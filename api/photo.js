// Shows profile photos from a PRIVATE Backblaze B2 bucket: the server fetches the file with its key.
// Only files inside profile-photos/ can be read.
import { watermark } from './_lib/watermark.js';

let cached = null; // B2 login, reused between requests

async function login(fresh) {
  if (!fresh && cached && Date.now() < cached.until) return cached;
  const basic = Buffer.from(`${process.env.B2_KEY_ID}:${process.env.B2_APPLICATION_KEY}`).toString('base64');
  const res = await fetch('https://api.backblazeb2.com/b2api/v2/b2_authorize_account', { headers: { Authorization: `Basic ${basic}` } });
  if (!res.ok) throw new Error('B2 login failed');
  cached = { ...(await res.json()), until: Date.now() + 12 * 60 * 60 * 1000 };
  return cached;
}

export default async function handler(req, res) {
  const file = new URL(req.url, 'http://x').searchParams.get('f') || '';
  if (req.method !== 'GET' || !/^profile-photos\/[A-Za-z0-9_-]*\.(jpg|png|webp)$/.test(file)) return res.status(404).json({ error: 'Not found' });
  // only the website's own code may load a photo: opening the address, or putting it on another site, gets nothing
  const from = req.headers['sec-fetch-site'];
  if (req.headers['x-ar-photo'] !== '1' || (from && from !== 'same-origin')) return res.status(404).json({ error: 'Not found' });
  try {
    const get = async (auth) => fetch(`${auth.downloadUrl}/file/${process.env.B2_BUCKET_NAME}/${file}`, { headers: { Authorization: auth.authorizationToken } });
    let found = await get(await login());
    if (found.status === 401) found = await get(await login(true));
    if (!found.ok) return res.status(404).json({ error: 'Photo not found' });
    const marked = await watermark(Buffer.from(await found.arrayBuffer()));
    res.setHeader('Content-Type', 'image/jpeg');
    // no shared or disk cache, otherwise a saved copy would be served without the check above
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.statusCode = 200;
    return res.end(marked);
  } catch (err) {
    console.error('photo error:', err);
    return res.status(502).json({ error: 'Could not load the photo.' });
  }
}
