// With real keys in .env.local the site talks to Supabase + Backblaze.
// Without them it runs in LOCAL TEST MODE: everything stays in this browser.
const env = import.meta.env;
export const SUPABASE_URL = env.VITE_SUPABASE_URL || '';
export const SUPABASE_KEY = env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY || '';
export const LOCAL_MODE =
  !/^https?:\/\//.test(SUPABASE_URL) || SUPABASE_URL.includes('xxxx') || !SUPABASE_KEY || SUPABASE_KEY.startsWith('your-');
