// Removes a deleted member's photo from Backblaze. Best effort: the account is deleted even if this fails.
export async function removePhoto(db, ownerId, photoUrl) {
  try {
    const name = String(photoUrl || '').match(/profile-photos\/[A-Za-z0-9_-]*\.(jpg|png|webp)$/)?.[0];
    const { B2_KEY_ID, B2_APPLICATION_KEY, B2_BUCKET_ID } = process.env;
    if (!name || !B2_KEY_ID) return;
    // never remove a file that another profile also points to
    const others = await db.from('profiles').select('id').like('data->>photoUrl', `%${name}`).neq('id', ownerId);
    if (others.error || others.data.length) return;
    const auth = await (await fetch('https://api.backblazeb2.com/b2api/v2/b2_authorize_account', {
      headers: { Authorization: 'Basic ' + Buffer.from(`${B2_KEY_ID}:${B2_APPLICATION_KEY}`).toString('base64') },
    })).json();
    const call = async (path, body) => {
      const res = await fetch(`${auth.apiUrl}/b2api/v2/${path}`, { method: 'POST', headers: { Authorization: auth.authorizationToken }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error(`${path} ${res.status}`);
      return res.json();
    };
    const found = await call('b2_list_file_versions', { bucketId: B2_BUCKET_ID, prefix: name });
    for (const file of found.files.filter((f) => f.fileName === name)) await call('b2_delete_file_version', { fileName: file.fileName, fileId: file.fileId });
  } catch (err) {
    console.error('photo not removed:', err.message);
  }
}
