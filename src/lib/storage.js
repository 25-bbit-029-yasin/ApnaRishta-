import { supabase } from './supabaseClient.js';
import { LOCAL_MODE } from './config.js';

// Live mode: the compressed photo goes to Backblaze B2 through /api/b2-upload
// (only for signed-in members). Local test mode keeps it in the browser.
export async function uploadPhoto(dataUrl, fileNameHint = 'photo') {
  if (LOCAL_MODE || !String(dataUrl).startsWith('data:')) return { url: dataUrl };
  try {
    const { data } = await supabase.auth.getSession();
    const res = await fetch('/api/b2-upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token || ''}` },
      body: JSON.stringify({ dataUrl, fileNameHint }),
    });
    const body = await res.json();
    if (!res.ok) return { error: body.error || 'Photo upload failed.' };
    return { url: body.url };
  } catch {
    return { error: 'Photo upload failed: the server could not be reached.' };
  }
}
