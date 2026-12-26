import crypto from 'node:crypto';
import { adminClient, guard } from './_lib/supabase.js';

// Required environment variables (set these in Vercel -> Project -> Settings
// -> Environment Variables, and in a local .env.local for `npm run dev`):
//   B2_KEY_ID          - Backblaze "Application Key ID"
//   B2_APPLICATION_KEY - Backblaze "Application Key" (the secret)
//   B2_BUCKET_ID       - the bucket's ID (Backblaze console -> bucket details)
//   B2_BUCKET_NAME     - the bucket's name
//
// The bucket can stay private: photos are shown through /api/photo.

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB safety cap, matches the app's own photo size limit

// B2's own error code and text (no keys in it), so the screen shows what is wrong
async function why(response) {
  const body = await response.json().catch(() => ({}));
  return `${response.status} ${body.code || ''} ${body.message || ''}`.trim();
}

export default async function handler(req, res) {
  let step = 'start';
  try {
    if (!guard(req, res)) return;

    // only signed-in members may upload
    step = 'login check';
    const token = String(req.headers.authorization || '').replace(/^Bearer /, '');
    const { data: who } = token ? await adminClient().auth.getUser(token) : { data: null };
    if (!who?.user) return res.status(401).json({ error: 'Please log in to upload a photo.' });

    step = 'settings';
    const env = (name) => String(process.env[name] || '').trim();
    const [keyId, appKey, bucketId] = ['B2_KEY_ID', 'B2_APPLICATION_KEY', 'B2_BUCKET_ID'].map(env);
    const missing = ['B2_KEY_ID', 'B2_APPLICATION_KEY', 'B2_BUCKET_ID', 'B2_BUCKET_NAME'].filter((n) => !env(n));
    if (missing.length) return res.status(500).json({ error: `Missing on Vercel: ${missing.join(', ')}` });

    step = 'photo data';
    const { dataUrl, fileNameHint } = req.body || {};
    const match = String(dataUrl || '').match(/^data:(image\/(jpeg|png|webp));base64,(.*)$/);
    if (!match) return res.status(400).json({ error: 'Only JPG, PNG or WebP photos are allowed.' });
    const [, mimeType, kind, base64] = match;
    const buffer = Buffer.from(base64, 'base64');
    if (buffer.length > MAX_BYTES) return res.status(400).json({ error: 'Image is too large.' });

    step = 'B2 login';
    const authRes = await fetch('https://api.backblazeb2.com/b2api/v2/b2_authorize_account', {
      headers: { Authorization: 'Basic ' + Buffer.from(`${keyId}:${appKey}`).toString('base64') },
    });
    if (!authRes.ok) return res.status(502).json({ error: `B2 login failed: ${await why(authRes)}` });
    const auth = await authRes.json();

    const safeName = String(fileNameHint || 'photo').replace(/[^a-zA-Z0-9_-]/g, '');
    const fileName = `profile-photos/${safeName}-${Date.now()}.${kind === 'jpeg' ? 'jpg' : kind}`;
    const sha1 = crypto.createHash('sha1').update(buffer).digest('hex');

    // Backblaze sometimes refuses one upload address, so try up to 3 times with a new one
    let problem = '';
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        step = 'B2 upload address';
        const urlRes = await fetch(`${auth.apiUrl}/b2api/v2/b2_get_upload_url`, {
          method: 'POST',
          headers: { Authorization: auth.authorizationToken, 'Content-Type': 'application/json' },
          body: JSON.stringify({ bucketId }),
        });
        if (!urlRes.ok) { problem = `${step}: ${await why(urlRes)}`; continue; }
        const target = await urlRes.json();

        step = 'B2 upload';
        const uploadRes = await fetch(target.uploadUrl, {
          method: 'POST',
          headers: {
            Authorization: target.authorizationToken,
            'X-Bz-File-Name': encodeURIComponent(fileName),
            'Content-Type': mimeType,
            'Content-Length': String(buffer.length),
            'X-Bz-Content-Sha1': sha1,
          },
          body: buffer,
        });
        if (!uploadRes.ok) { problem = `${step}: ${await why(uploadRes)}`; continue; }
        const uploaded = await uploadRes.json();
        return res.status(200).json({ url: `/api/photo?f=${uploaded.fileName}` });
      } catch (err) {
        problem = `${step}: ${err.cause?.code || err.name}`;
      }
    }
    console.error('b2-upload:', problem);
    return res.status(502).json({ error: `Photo upload failed at ${problem}` });
  } catch (err) {
    console.error('b2-upload error:', err);
    return res.status(500).json({ error: `Photo upload failed at ${step}: ${err.cause?.code || err.name}` });
  }
}
