import { adminClient, publicClient, guard } from './_lib/supabase.js';

// Log in with a mobile number. The number is matched on the server, and a session
// is returned only when the password is right.
export default async function handler(req, res) {
  if (!guard(req, res)) return;
  const digits = String(req.body?.phone || '').replace(/\D/g, '');
  const password = String(req.body?.password || '');
  const wrong = () => res.status(401).json({ error: 'Wrong number or password.' });
  if (digits.length < 7 || !password) return wrong();

  const { data, error } = await adminClient().from('member_private').select('email, mobile');
  if (error) return res.status(500).json({ error: 'server' });
  const match = data.find((c) => String(c.mobile || '').replace(/\D/g, '').endsWith(digits.slice(-9)));
  if (!match) return wrong();

  const result = await publicClient().auth.signInWithPassword({ email: match.email, password });
  if (result.error) return wrong();
  const { access_token, refresh_token } = result.data.session;
  res.status(200).json({ access_token, refresh_token });
}
