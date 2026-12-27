import { verifyAdminToken } from './_lib/adminToken.js';
import { adminClient, publicClient, guard } from './_lib/supabase.js';
import { AI_DEFAULTS, judge, testAi, adminChat, listModels } from '../src/lib/gemini.js';

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  const { action, token, settings = {}, question, text, recent, history, activity, toId, dismiss } = req.body || {};
  const db = adminClient();
  const { data: row, error } = await db.from('admin_settings').select('data').eq('id', 'ai').maybeSingle();
  if (error) return res.status(500).json({ error: error.message });
  const saved = { ...AI_DEFAULTS, ...row?.data };
  saved.key = saved.key || process.env.GEMINI_API_KEY || '';
  const readAlerts = async () => (await db.from('admin_settings').select('data').eq('id', 'alerts').maybeSingle()).data?.data?.list || [];
  const saveAlerts = (list) => db.from('admin_settings').upsert({ id: 'alerts', data: { list } });

  if (action === 'report') { // signed-in members only; names come from the server
    const { data } = await publicClient().auth.getUser(String(req.headers.authorization || '').replace('Bearer ', ''));
    if (!data?.user) return res.status(401).json({ error: 'Please log in.' });
    const nameOf = async (id) => {
      const p = (await db.from('profiles').select('data').eq('id', id).maybeSingle()).data?.data;
      return `${p?.firstName || ''} ${p?.lastName || ''}`.trim() || 'Member';
    };
    const alert = {
      id: `alert-${Date.now()}-${data.user.id.slice(0, 4)}`, fromId: data.user.id, fromName: await nameOf(data.user.id),
      toId: String(toId || ''), toName: toId ? await nameOf(String(toId)) : 'Profile page',
      text: String(text || '').slice(0, 500), at: new Date().toISOString(),
    };
    await saveAlerts([alert, ...(await readAlerts())].slice(0, 200));
    return res.status(200).json({ ok: true });
  }

  if (action === 'check') { // signed-in members only
    const jwt = String(req.headers.authorization || '').replace('Bearer ', '');
    const { data } = await publicClient().auth.getUser(jwt);
    if (!data?.user) return res.status(401).json({ error: 'Please log in.' });
    const lines = Array.isArray(recent) ? recent.slice(-6).map((m) => String(m).slice(0, 500)) : [];
    return res.status(200).json({ block: await judge(saved, String(text || '').slice(0, 1000), lines) });
  }

  let session = null;
  try { session = verifyAdminToken(token); } catch {}
  if (!session) return res.status(401).json({ error: 'Admin session expired. Please log in again.' });

  if (action === 'alerts') {
    let alerts = await readAlerts();
    if (dismiss) { alerts = alerts.filter((a) => a.id !== dismiss); await saveAlerts(alerts); }
    return res.status(200).json({ alerts });
  }
  if (action === 'models') return res.status(200).json(await listModels(saved));
  if (action === 'chat') {
    const { data: rows, error: countError } = await db.from('profiles').select('status, gender:data->>gender');
    const count = (key) => (rows || []).reduce((all, r) => ({ ...all, [r[key] || 'unknown']: (all[r[key] || 'unknown'] || 0) + 1 }), {});
    const stats = countError ? null : { totalProfiles: rows.length, byStatus: count('status'), byGender: count('gender') };
    const result = await adminChat(saved, Array.isArray(history) ? history : [], activity || [], stats);
    if (result.rules) await db.from('admin_settings').upsert({ id: 'ai', data: { ...saved, instructions: result.rules, key: row?.data?.key || '' } });
    return res.status(200).json(result);
  }

  // an empty key field keeps the saved key
  const next = { ...saved, ...settings, key: settings.key || saved.key || '' };
  if (action === 'test') return res.status(200).json(await testAi(next, question));
  if (action === 'save') {
    const result = await db.from('admin_settings').upsert({ id: 'ai', data: next });
    if (result.error) return res.status(500).json({ error: result.error.message });
  }
  const { key, ...safe } = next; // the key never goes back to the browser
  return res.status(200).json({ ...safe, hasKey: Boolean(key) });
}
