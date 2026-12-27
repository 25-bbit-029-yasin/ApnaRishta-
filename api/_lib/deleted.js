// A short record for the admin of who was deleted: name, city and date only. No contacts, photo or details.
export async function deletedList(db) {
  const { data } = await db.from('admin_settings').select('data').eq('id', 'deleted').maybeSingle();
  return data?.data?.list || [];
}
export async function recordDeleted(db, id, profile = {}, by) {
  const entry = { id, name: `${profile.firstName || ''} ${profile.lastName || ''}`.trim(), city: profile.city || '', by, at: new Date().toISOString() };
  await db.from('admin_settings').upsert({ id: 'deleted', data: { list: [entry, ...(await deletedList(db))].slice(0, 500) } });
}
