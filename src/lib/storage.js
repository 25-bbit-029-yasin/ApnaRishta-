import { supabase } from './supabaseClient.js';
import { LOCAL_MODE } from './config.js';

// big phone photos are shrunk before sending, because the server rejects large requests
async function shrink(dataUrl) {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const scale = Math.min(1, 800 / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

// Live mode: the photo goes to Backblaze B2 through /api/b2-upload (signed-in members only).
// Local test mode keeps it in the browser.
export async function uploadPhoto(dataUrl, fileNameHint = 'photo') {
  if (LOCAL_MODE || !String(dataUrl).startsWith('data:')) return { url: dataUrl };
  let small;
  try { small = await shrink(dataUrl); } catch { return { error: 'This photo type cannot be opened. Please choose a JPG photo or a screenshot.' }; }
  try {
    const { data } = await supabase.auth.getSession();
    const res = await fetch('/api/b2-upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token || ''}` },
      body: JSON.stringify({ dataUrl: small, fileNameHint }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.url) return { error: `${body.error || 'Photo upload failed.'} (code ${res.status})` };
    return { url: body.url };
  } catch {
    return { error: 'Photo upload failed: no internet connection to the server.' };
  }
}
