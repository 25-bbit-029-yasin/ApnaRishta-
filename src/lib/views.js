import { supabase } from './supabaseClient.js';

export async function recordView(profileId) {
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) return;
  await fetch('/api/social', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ view: profileId }) });
}
