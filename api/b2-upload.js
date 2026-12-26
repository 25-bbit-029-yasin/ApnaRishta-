import crypto from 'node:crypto';
import { adminClient, guard } from './_lib/supabase.js';

// Required environment variables (set these in Vercel -> Project -> Settings
// -> Environment Variables, and in a local .env.local for `npm run dev`):
//   B2_KEY_ID          - Backblaze "Application Key ID"
//   B2_APPLICATION_KEY - Backblaze "Application Key" (the secret)
//   B2_BUCKET_ID       - the bucket's ID (Backblaze console -> bucket details)
//   B2_BUCKET_NAME     - the bucket's name
//
<<<<<<< HEAD
// The bucket can stay private: photos are shown through /api/photo.
=======
// The bucket must be set to "public" so the returned URL loads directly in
// <img> tags without extra authorization.
>>>>>>> 6480a62eba34c56bcd432876488f2e4ae467fb47

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB safety cap, matches the app's own photo size limit

export default async function handler(req, res) {
  if (!guard(req, res)) return;

  // only signed-in members may upload
  const token = String(req.headers.authorization || '').replace(/^Bearer /, '');
  const { data: who } = token ? await adminClient().auth.getUser(token) : { data: null };
  if (!who?.user) return res.status(401).json({ error: 'Please log in to upload a photo.' });

  const { B2_KEY_ID, B2_APPLICATION_KEY, B2_BUCKET_ID, B2_BUCKET_NAME } = process.env;
  if (!B2_KEY_ID || !B2_APPLICATION_KEY || !B2_BUCKET_ID || !B2_BUCKET_NAME) {
    res.status(500).json({ error: 'Backblaze B2 is not configured on the server yet.' });
    return;
  }

  try {
    const { dataUrl, fileNameHint } = req.body || {};
    if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
      res.status(400).json({ error: 'No image data received.' });
      return;
    }

    const match = dataUrl.match(/^data:(.+?);base64,(.*)$/);
    if (!match) {
      res.status(400).json({ error: 'Image data was not in the expected format.' });
      return;
    }
    const mimeType = match[1];
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
      res.status(400).json({ error: 'Only JPG, PNG or WebP photos are allowed.' });
      return;
    }
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > MAX_BYTES) {
      res.status(400).json({ error: 'Image is too large.' });
      return;
    }

    // 1. Authorize with Backblaze
    const authRes = await fetch('https://api.backblazeb2.com/b2api/v2/b2_authorize_account', {
      headers: { Authorization: 'Basic ' + Buffer.from(`${B2_KEY_ID}:${B2_APPLICATION_KEY}`).toString('base64') },
    });
    if (!authRes.ok) {
      res.status(502).json({ error: 'Could not authenticate with Backblaze B2.' });
      return;
    }
    const auth = await authRes.json();

    // 2. Get a one-time upload URL for our bucket
    const uploadUrlRes = await fetch(`${auth.apiUrl}/b2api/v2/b2_get_upload_url`, {
      method: 'POST',
      headers: { Authorization: auth.authorizationToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({ bucketId: B2_BUCKET_ID }),
    });
    if (!uploadUrlRes.ok) {
      res.status(502).json({ error: 'Could not get an upload URL from Backblaze B2.' });
      return;
    }
    const uploadUrlData = await uploadUrlRes.json();

    // 3. Upload the file
    const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
    const safeName = (fileNameHint || 'photo').toString().replace(/[^a-zA-Z0-9_-]/g, '');
    const fileName = `profile-photos/${safeName}-${Date.now()}.${ext}`;
    const sha1 = crypto.createHash('sha1').update(buffer).digest('hex');

    const uploadRes = await fetch(uploadUrlData.uploadUrl, {
      method: 'POST',
      headers: {
        Authorization: uploadUrlData.authorizationToken,
        'X-Bz-File-Name': encodeURIComponent(fileName),
        'Content-Type': mimeType,
        'Content-Length': String(buffer.length),
        'X-Bz-Content-Sha1': sha1,
      },
      body: buffer,
    });
    if (!uploadRes.ok) {
      const text = await uploadRes.text();
      console.error('B2 upload failed:', text);
      res.status(502).json({ error: 'Uploading the photo to Backblaze B2 failed.' });
      return;
    }
    const uploaded = await uploadRes.json();

<<<<<<< HEAD
    res.status(200).json({ url: `/api/photo?f=${uploaded.fileName}` });
=======
    const publicUrl = `${auth.downloadUrl}/file/${B2_BUCKET_NAME}/${uploaded.fileName}`;
    res.status(200).json({ url: publicUrl });
>>>>>>> 6480a62eba34c56bcd432876488f2e4ae467fb47
  } catch (err) {
    console.error('b2-upload error:', err);
    res.status(500).json({ error: 'Unexpected error while uploading the photo.' });
  }
}
