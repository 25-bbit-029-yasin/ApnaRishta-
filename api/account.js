// A signed-in member hides, shows or permanently deletes their own account
import { adminClient, publicClient, guard } from './_lib/supabase.js';
import { removePhoto } from './_lib/b2.js';
import { recordDeleted } from './_lib/deleted.js';
import { purgeMember } from './_lib/social.js';

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  const db = adminClient();
  const token = String(req.headers.authorization || '').replace(/^Bearer /, '');
  const { data: who } = token ? await db.auth.getUser(token) : { data: null };
  const user = who?.user;
  if (!user) return res.status(401).json({ error: 'Please log in again.' });

  const { data: row } = await db.from('profiles').select('status, data').eq('id', user.id).maybeSingle();
  if (!row) return res.status(404).json({ error: 'Profile not found.' });
  if (row.status === 'blocked') return res.status(403).json({ error: 'This account is suspended.' });
  const { action } = req.body || {};

  if (action === 'deactivate' || action === 'activate') {
    const off = action === 'deactivate';
    if (!off && row.status !== 'deactivated') return res.status(400).json({ error: 'This profile is not deactivated.' });
    // the database only shows "approved" profiles to other people, so this hides it everywhere
    const { error } = await db.from('profiles')
      .update({ status: off ? 'deactivated' : 'approved', data: { ...row.data, deactivatedAt: off ? Date.now() : null } })
      .eq('id', user.id);
    return error ? res.status(500).json({ error: error.message }) : res.status(200).json({ ok: true });
  }

  if (action === 'delete') {
    // ask for the password again, so an open phone is not enough to delete the account
    const check = await publicClient().auth.signInWithPassword({ email: user.email, password: String(req.body.password || '') });
    if (check.error || check.data.user.id !== user.id) return res.status(401).json({ error: 'wrongPassword' });
    // the login goes first: if it fails, nothing else is touched
    const gone = await db.auth.admin.deleteUser(user.id);
    if (gone.error) return res.status(500).json({ error: gone.error.message });
    await removePhoto(db, user.id, row.data?.photoUrl);
    const { error } = await db.from('profiles').delete().eq('id', user.id); // contact details go with it
    if (error) return res.status(500).json({ error: error.message });
    await purgeMember(db, user.id).catch((e) => console.error('purge:', e.message));
    await recordDeleted(db, user.id, row.data, 'member');
    return res.status(200).json({ ok: true });
  }

  res.status(400).json({ error: 'Unknown action.' });
}
