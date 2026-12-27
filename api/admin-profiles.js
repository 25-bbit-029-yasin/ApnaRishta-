import { verifyAdminToken } from './_lib/adminToken.js';
import { removePhoto } from './_lib/b2.js';
import { deletedList, recordDeleted } from './_lib/deleted.js';
import { purgeMember } from './_lib/social.js';
import { adminClient, guard } from './_lib/supabase.js';
import { checkSite } from '../src/lib/site.js';

export default async function handler(req, res) {
  if (!guard(req, res)) return;

  const { token, action, profileId, pages, featured } = req.body || {};
  let session = null;
  try { session = verifyAdminToken(token); } catch {}
  if (!session) return res.status(401).json({ error: 'Admin session expired. Please log in again.' });

  const db = adminClient();
  const fail = (error) => res.status(500).json({ error: error.message });

  if (action === 'list') {
    const [profiles, contacts] = await Promise.all([
      db.from('profiles').select('*').order('created_at', { ascending: false }),
      db.from('member_private').select('*'),
    ]);
    if (profiles.error || contacts.error) return fail(profiles.error || contacts.error);
    const byId = Object.fromEntries(contacts.data.map((c) => [c.id, c]));
    return res.status(200).json({
      deleted: await deletedList(db),
      profiles: profiles.data.map((row) => ({
        ...row.data, id: row.id, status: row.status, isDemo: row.is_demo,
        email: byId[row.id]?.email || '', mobile: byId[row.id]?.mobile || '',
      })),
    });
  }

  if (action === 'savePages') {
    const { error } = await db.from('custom_pages').upsert({ id: 'main', data: pages || {} });
    return error ? fail(error) : res.status(200).json({ ok: true });
  }

  if (action === 'saveSite') {
    const checked = checkSite(req.body.site);
    if (checked.error) return res.status(400).json(checked);
    const { error } = await db.from('custom_pages').upsert({ id: 'site', data: checked.site });
    return error ? fail(error) : res.status(200).json({ ok: true });
  }

  if (!profileId) return res.status(400).json({ error: 'Missing profileId.' });

  if (action === 'delete') {
    const { data: row } = await db.from('profiles').select('data').eq('id', profileId).maybeSingle();
    if (row) await removePhoto(db, profileId, row.data?.photoUrl);
    const { error } = await db.from('profiles').delete().eq('id', profileId);
    if (error) return fail(error);
    await db.auth.admin.deleteUser(profileId); // sample rows have no login account
    await purgeMember(db, profileId).catch((e) => console.error('purge:', e.message));
    if (row) await recordDeleted(db, profileId, row.data, 'admin');
    return res.status(200).json({ ok: true });
  }

  if (action === 'setPassword') { // old passwords are stored scrambled and can never be read, only replaced
    const password = String(req.body.password || '');
    if (password.length < 8) return res.status(400).json({ error: 'Password is too short.' });
    const { error } = await db.auth.admin.updateUserById(profileId, { password });
    return error ? fail(error) : res.status(200).json({ ok: true });
  }

  if (action === 'reopen') {
    const { data: row } = await db.from('profiles').select('data').eq('id', profileId).maybeSingle();
    if (!row) return res.status(404).json({ error: 'Profile not found.' });
    const data = { ...row.data, reopenRequest: null, ...(req.body.accept ? { rishtaDone: false, doneAt: null } : {}) };
    const { error } = await db.from('profiles').update({ data }).eq('id', profileId);
    return error ? fail(error) : res.status(200).json({ ok: true });
  }

  if (['approve', 'block', 'unblock', 'feature'].includes(action)) {
    const { data: row } = await db.from('profiles').select('data').eq('id', profileId).maybeSingle();
    if (!row) return res.status(404).json({ error: 'Profile not found.' });
    const change = action === 'feature'
      ? { data: { ...row.data, isFeatured: Boolean(featured) } }
      : { status: action === 'block' ? 'blocked' : 'approved' };
    const { error } = await db.from('profiles').update(change).eq('id', profileId);
    return error ? fail(error) : res.status(200).json({ ok: true });
  }

  res.status(400).json({ error: 'Unknown action.' });
}
