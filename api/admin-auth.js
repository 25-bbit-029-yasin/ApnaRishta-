import crypto from 'node:crypto';
import { signAdminToken } from './_lib/adminToken.js';
import { adminClient, guard } from './_lib/supabase.js';

const DEFAULT_CRED = {
  u: 'scoreadmin',
  p: 'd9ee8db24538342662717e6b3260c0e9fe8896365f949a19b1399bb40322c68d',
  r: 'f59cf62df91564f214201f849eeab4f5275677d5d8509eb639afe49d06118265',
};
const hash = (v) => crypto.createHash('sha256').update('apna-rishta::' + v).digest('hex');

async function readCred() {
  const { data, error } = await adminClient().from('admin_settings').select('data').eq('id', 'main').maybeSingle();
  // never fall back to the default password just because the database did not answer
  if (error) throw new Error('Could not read the admin settings: ' + error.message);
  return data?.data || DEFAULT_CRED;
}
async function writeCred(cred) {
  const { error } = await adminClient().from('admin_settings').upsert({ id: 'main', data: cred });
  if (error) throw new Error(error.message);
}

export default async function handler(req, res) {
  if (!guard(req, res)) return;

  const { action, u, p, r, n } = req.body || {};
  let cred;
  try {
    cred = await readCred();
  } catch (err) {
    console.error(err.message);
    return res.status(500).json({ error: 'The database could not be reached. Check the keys and run supabase-schema.sql.' });
  }

  if (action === 'login') {
    if (u?.trim() === cred.u && hash(p || '') === cred.p) {
      try {
        res.status(200).json({ ok: true, token: signAdminToken(cred.u) });
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    } else {
      res.status(401).json({ error: 'Wrong username or password.' });
    }
    return;
  }

  if (action === 'resetWithRecoveryCode') {
    if (u?.trim() !== cred.u || hash((r || '').trim().toUpperCase()) !== cred.r) {
      res.status(401).json({ error: 'Username or recovery code is wrong.' });
      return;
    }
    if (!n || n.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }
    await writeCred({ ...cred, p: hash(n) });
    res.status(200).json({ ok: true });
    return;
  }

  if (action === 'updateCredentials') {
    const { cur, newU, newP } = req.body || {};
    if (hash(cur || '') !== cred.p) {
      res.status(401).json({ error: 'Current password is wrong.' });
      return;
    }
    if (!newU?.trim()) {
      res.status(400).json({ error: 'Username is required.' });
      return;
    }
    if (newP && newP.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }
    await writeCred({ ...cred, u: newU.trim(), p: newP ? hash(newP) : cred.p });
    res.status(200).json({ ok: true, u: newU.trim() });
    return;
  }

  res.status(400).json({ error: 'Unknown action.' });
}
