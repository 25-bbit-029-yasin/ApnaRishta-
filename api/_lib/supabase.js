import { createClient } from '@supabase/supabase-js';

const url = () => process.env.VITE_SUPABASE_URL;
const secret = () => process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const publicKey = () => process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
const options = { auth: { persistSession: false, autoRefreshToken: false } };

export const configured = () => Boolean(url() && secret());
export const adminClient = () => createClient(url(), secret(), options);
export const publicClient = () => createClient(url(), publicKey(), options);

// common checks for every function
export function guard(req, res) {
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return false; }
  if (!configured()) { res.status(500).json({ error: 'Server is not configured: add the Supabase keys.' }); return false; }
  return true;
}
