// Interests, chat, notifications and reports are kept as rows "s:<kind>:<id>" in admin_settings,
// a table only the server can read, so no database change is needed.
export const key = (kind, id) => `s:${kind}:${id}`;

export async function list(db, kind, narrow = (q) => q) {
  const { data, error } = await narrow(db.from('admin_settings').select('data').like('id', `s:${kind}:%`)).order('data->_at', { ascending: false }).limit(1000);
  if (error) throw new Error(error.message);
  return data.map((r) => r.data);
}
export async function one(db, kind, id) {
  const { data } = await db.from('admin_settings').select('data').eq('id', key(kind, id)).maybeSingle();
  return data?.data || null;
}
export async function save(db, kind, item) {
  const { error } = await db.from('admin_settings').upsert({ id: key(kind, item.id), data: { _at: Date.now(), ...item } });
  if (error) throw new Error(error.message);
}
export const drop = (db, kind, id) => db.from('admin_settings').delete().eq('id', key(kind, id));

// everything that belongs to a deleted account (reports are kept for safety)
export async function purgeMember(db, uid) {
  const mine = await list(db, 'interest', (q) => q.or(`data->>senderId.eq.${uid},data->>receiverId.eq.${uid}`));
  for (const i of mine) {
    await db.from('admin_settings').delete().like('id', 's:msg:%').eq('data->>interestId', i.id);
    await db.from('admin_settings').delete().like('id', 's:voice:%').eq('data->>interestId', i.id);
    await drop(db, 'interest', i.id);
  }
  await drop(db, 'fav', uid);
  await db.from('admin_settings').delete().like('id', 's:view:%').eq('data->>target', uid);
  await db.from('admin_settings').delete().like('id', 's:view:%').eq('data->>viewer', uid);
  await db.from('admin_settings').delete().like('id', 's:notif:%').eq('data->>userId', uid);
}
