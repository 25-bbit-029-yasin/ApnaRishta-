// Shared interests, chat, notifications and reports. The server decides what each person may change and see.
import crypto from 'node:crypto';
import { adminClient, guard } from './_lib/supabase.js';
import { verifyAdminToken } from './_lib/adminToken.js';
import { list, one, save, drop } from './_lib/social.js';
import { blockedInChat } from '../src/lib/chatGuard.js';
import { AI_DEFAULTS, judgeVoice } from '../src/lib/gemini.js';

const DAY = 24 * 60 * 60 * 1000;

const ID = /^[A-Za-z0-9_-]{3,80}$/;
const str = (v, max = 300) => String(v ?? '').slice(0, max);
const items = (changes, name) => (Array.isArray(changes?.[name]) ? changes[name] : []).slice(0, 200).filter((x) => x && ID.test(x.id));
const strip = (all) => all.map(({ _at, ...x }) => x);
const bansOf = async (db) => (await one(db, 'bans', 'all'))?.list || [];

// A private live channel per member. The server only says "something new", never what; the screen then asks as usual.
const channelOf = (uid) => `ar-${crypto.createHmac('sha256', String(process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '')).update(uid).digest('hex').slice(0, 32)}`;

async function ping(uids, payload = {}, event = 'ping') {
  if (!uids.size) return;
  const base = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    await fetch(`${base}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: { apikey: secret, Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [...uids].map((id) => ({ topic: channelOf(id), event, payload })) }),
      signal: AbortSignal.timeout(2000),
    });
  } catch (err) {
    console.error('ping not sent:', err.message); // the screens still check by themselves every few seconds
  }
}

// The short way for chat: everything is checked at once, saved, and pushed straight to the other person.
async function quickSend(db, uid, x) {
  const [profile, rel, bans, old, mine] = await Promise.all([
    db.from('profiles').select('status').eq('id', uid).maybeSingle(),
    one(db, 'interest', str(x.interestId, 80)),
    bansOf(db),
    one(db, 'msg', x.id),
    list(db, 'msg', (q) => q.eq('data->>interestId', str(x.interestId, 80)).eq('data->>senderId', uid)),
  ]);
  if (old) return old.senderId === uid;
  const text = str(x.text, 2000).trim();
  const recent = mine.slice(0, 6).reverse().map((m) => m.guardText ?? m.text);
  if (!profile.data || profile.data.status === 'blocked' || !rel || (rel.senderId !== uid && rel.receiverId !== uid) || rel.status !== 'accepted' || bans.includes(uid) || !text || blockedInChat(text, recent)) return false;
  const message = { id: x.id, interestId: rel.id, senderId: uid, status: 'sent', text, time: str(x.time, 20) };
  await save(db, 'msg', message);
  await ping(new Set([rel.senderId === uid ? rel.receiverId : rel.senderId]), { message }, 'msg');
  return true;
}

// Voice messages: the sound is kept in its own row, so the regular check stays small.
async function sendVoice(db, uid, x) {
  const interestId = str(x.interestId, 80);
  const [profile, rel, bans, old] = await Promise.all([
    db.from('profiles').select('status').eq('id', uid).maybeSingle(), one(db, 'interest', interestId), bansOf(db), one(db, 'msg', x.id),
  ]);
  const data = String(x.data || '');
  const mime = String(x.mime || '').split(';')[0];
  if (old || !profile.data || profile.data.status === 'blocked' || !rel || (rel.senderId !== uid && rel.receiverId !== uid) || rel.status !== 'accepted' || bans.includes(uid)
    || !/^audio\/(webm|mp4|ogg|mpeg|aac)$/.test(mime) || !/^[A-Za-z0-9+/=]{100,3000000}$/.test(data)) return { ok: false };
  // the AI listens for numbers and IDs, when it is switched on in the admin panel
  const ai = (await db.from('admin_settings').select('data').eq('id', 'ai').maybeSingle()).data?.data;
  const settings = { ...AI_DEFAULTS, ...ai };
  settings.key = settings.key || process.env.GEMINI_API_KEY || '';
  if (await judgeVoice(settings, mime, data)) return { ok: false, blocked: true };
  const message = { id: x.id, interestId: rel.id, senderId: uid, status: 'sent', text: '', voice: { secs: Math.min(60, Math.max(1, Math.round(Number(x.secs) || 1))) }, time: str(x.time, 20) };
  await save(db, 'voice', { id: x.id, interestId: rel.id, mime, data });
  await save(db, 'msg', message);
  await ping(new Set([rel.senderId === uid ? rel.receiverId : rel.senderId]), { message }, 'msg');
  return { ok: true, message };
}

// the sound of one voice message, for the two people in that chat (or the admin)
async function getVoice(db, id, uid) {
  const sound = ID.test(id) ? await one(db, 'voice', id) : null;
  if (!sound) return null;
  if (uid) {
    const rel = await one(db, 'interest', sound.interestId);
    if (!rel || (rel.senderId !== uid && rel.receiverId !== uid)) return null;
  }
  return { mime: sound.mime, data: sound.data };
}

// delivered / seen ticks, told to the sender at once
async function quickAck(db, uid, ids, status) {
  await Promise.all(ids.map(async (id) => {
    const old = await one(db, 'msg', id);
    if (!old || old.senderId === uid || old.status === 'seen' || old.status === status) return;
    const rel = await one(db, 'interest', old.interestId);
    if (!rel || (rel.senderId !== uid && rel.receiverId !== uid)) return;
    const { _at, ...message } = old;
    await save(db, 'msg', { ...old, status });
    await ping(new Set([old.senderId]), { message: { ...message, status } }, 'msg');
  }));
}

// numbers a member sees about their own profile
async function myNumbers(db, uid, interests) {
  const [views, favs] = await Promise.all([list(db, 'view', (q) => q.eq('data->>target', uid)), list(db, 'fav')]);
  return {
    visitors: views.length,
    views: views.reduce((n, v) => n + (v.count || 1), 0),
    interested: interests.filter((i) => i.receiverId === uid).length,
    favourites: favs.filter((f) => f.list?.includes(uid)).length,
  };
}

async function memberChanges(db, uid, changes, refused, touched) {
  const tell = (rel) => touched.add(rel.senderId === uid ? rel.receiverId : rel.senderId);
  const banned = (await bansOf(db)).includes(uid);
  for (const x of items(changes, 'interests')) {
    const old = await one(db, 'interest', x.id);
    if (old) {
      if (old.receiverId === uid && ['accepted', 'declined', 'rejected'].includes(x.status)) { await save(db, 'interest', { ...old, status: x.status }); tell(old); }
      continue;
    }
    const { data: other } = await db.from('profiles').select('status').eq('id', str(x.receiverId, 80)).maybeSingle();
    const both = await list(db, 'interest', (q) => q.in('data->>senderId', [uid, str(x.receiverId, 80)]).in('data->>receiverId', [uid, str(x.receiverId, 80)]));
    if (x.senderId !== uid || x.receiverId === uid || other?.status !== 'approved' || both.length) { refused.push('interest'); continue; }
    await save(db, 'interest', { id: x.id, senderId: uid, receiverId: x.receiverId, status: 'pending', directContactUnlocked: false, createdAt: str(x.createdAt, 30), message: 'Hi, I would like to connect our family via Apna Rishta.' });
    touched.add(x.receiverId);
  }
  for (const id of (Array.isArray(changes?.withdrawn) ? changes.withdrawn : []).slice(0, 50)) {
    const old = await one(db, 'interest', str(id, 80));
    if (old?.senderId === uid) { await drop(db, 'interest', old.id); tell(old); }
  }
  for (const x of items(changes, 'messages')) {
    const old = await one(db, 'msg', x.id);
    const rel = await one(db, 'interest', str(old ? old.interestId : x.interestId, 80));
    if (!rel || (rel.senderId !== uid && rel.receiverId !== uid)) { refused.push('message'); continue; }
    if (old) {
      const next = { ...old };
      if (Array.isArray(x.hiddenFor) && x.hiddenFor.includes(uid)) next.hiddenFor = [...new Set([...(old.hiddenFor || []), uid])];
      if (old.senderId !== uid && ['delivered', 'seen'].includes(x.status) && old.status !== 'seen') next.status = x.status;
      if (old.senderId === uid && x.deleted && !old.deleted) {
        Object.assign(next, { deleted: true, text: '', guardText: old.guardText ?? old.text });
        if (old.voice) await drop(db, 'voice', old.id);
      }
      // the sender may correct their own text for 24 hours; the number rule applies again
      if (old.senderId === uid && !x.deleted && Number(x.editedAt) > (old.editedAt || 0)) {
        const others = await list(db, 'msg', (q) => q.eq('data->>interestId', rel.id).eq('data->>senderId', uid));
        const recent = others.filter((m) => m.id !== old.id).slice(0, 6).reverse().map((m) => m.guardText ?? m.text);
        const text = str(x.text, 2000).trim();
        if (!old.deleted && !old.voice && !old.editedByAdmin && !banned && rel.status === 'accepted' && Date.now() - old._at < DAY && text && !blockedInChat(text, recent)) {
          Object.assign(next, { text, edited: true, editedAt: Number(x.editedAt), originalText: old.originalText ?? old.text });
        } else refused.push('message');
      }
      await save(db, 'msg', next);
      tell(rel);
      continue;
    }
    const before = await list(db, 'msg', (q) => q.eq('data->>interestId', rel.id).eq('data->>senderId', uid));
    const recent = before.slice(0, 6).reverse().map((m) => m.guardText ?? m.text);
    const text = str(x.text, 2000).trim();
    if (x.senderId !== uid || rel.status !== 'accepted' || banned || !text || blockedInChat(text, recent)) { refused.push('message'); continue; }
    await save(db, 'msg', { id: x.id, interestId: rel.id, senderId: uid, status: 'sent', text, time: str(x.time, 20) });
    tell(rel);
  }
  for (const x of items(changes, 'notifications')) {
    const old = await one(db, 'notif', x.id);
    if (old) { if (old.userId === uid) await save(db, 'notif', { ...old, read: Boolean(x.read) }); continue; }
    const to = str(x.userId, 80);
    if (to !== uid) {
      const linked = await list(db, 'interest', (q) => q.in('data->>senderId', [uid, to]).in('data->>receiverId', [uid, to]));
      if (!linked.length || blockedInChat(str(x.bodyEn), []) ) continue;
    }
    await save(db, 'notif', { id: x.id, userId: to, titleEn: str(x.titleEn, 120), titleUr: str(x.titleUr, 120), bodyEn: str(x.bodyEn), bodyUr: str(x.bodyUr), read: false, time: str(x.time, 30) });
    if (to !== uid) touched.add(to);
  }
  for (const x of items(changes, 'reports')) {
    if (await one(db, 'report', x.id)) continue;
    const nameOf = async (id) => {
      const p = (await db.from('profiles').select('data').eq('id', id).maybeSingle()).data?.data;
      return p ? `${p.firstName} ${p.lastName}` : '';
    };
    const target = await nameOf(str(x.targetProfileId, 80));
    if (!target) continue;
    await save(db, 'report', { id: x.id, reporterId: uid, reporterName: await nameOf(uid), targetProfileId: x.targetProfileId, targetName: target, reason: str(x.reason, 500), status: 'open', createdAt: str(x.createdAt, 30) });
  }
}

// one row per browser: city and country come from Vercel, the IP address is not stored
async function recordVisit(db, req, id) {
  const place = (name) => { try { return str(decodeURIComponent(req.headers[name] || ''), 60); } catch { return ''; } };
  const old = await one(db, 'visit', id);
  const { _at, ...before } = old || {};
  await save(db, 'visit', { ...before, id, first: before.first || Date.now(), visits: (before.visits || 0) + 1, city: place('x-vercel-ip-city'), country: place('x-vercel-ip-country') });
}

async function adminStats(db) {
  const count = async (kind) => (await db.from('admin_settings').select('id', { count: 'exact', head: true }).like('id', `s:${kind}:%`)).count || 0;
  const visits = await list(db, 'visit');
  const interests = await list(db, 'interest');
  const favs = await list(db, 'fav');
  const places = {};
  for (const v of visits) {
    const name = [v.city, v.country].filter(Boolean).join(', ') || 'Unknown';
    places[name] = (places[name] || 0) + 1;
  }
  const day = (t) => new Date(t + 5 * 3600000).toISOString().slice(0, 10); // Pakistan time
  return {
    visitors: await count('visit'),
    today: visits.filter((v) => day(v._at) === day(Date.now())).length,
    visits: visits.reduce((n, v) => n + (v.visits || 1), 0),
    places: Object.entries(places).sort((x, y) => y[1] - x[1]).slice(0, 15),
    recent: visits.slice(0, 15).map((v) => ({ city: v.city, country: v.country, at: v._at, visits: v.visits })),
    interests: await count('interest'),
    interestedMembers: new Set(interests.map((i) => i.senderId)).size,
    accepted: interests.filter((i) => i.status === 'accepted').length,
    messages: await count('msg'),
    favourites: favs.reduce((n, f) => n + (f.list?.length || 0), 0),
    favouriteMembers: favs.filter((f) => f.list?.length).length,
  };
}

async function adminChanges(db, changes) {
  for (const x of items(changes, 'messages')) {
    const old = await one(db, 'msg', x.id);
    if (old) await save(db, 'msg', { ...old, ...x, senderId: old.senderId, interestId: old.interestId });
  }
  for (const x of items(changes, 'reports')) {
    const old = await one(db, 'report', x.id);
    if (old) await save(db, 'report', { ...old, status: x.status === 'resolved' ? 'resolved' : 'open' });
  }
  for (const x of items(changes, 'notifications')) if (!(await one(db, 'notif', x.id))) await save(db, 'notif', x);
  for (const x of items(changes, 'chatLog')) await save(db, 'chatlog', x);
  if (Array.isArray(changes?.chatBans)) await save(db, 'bans', { id: 'all', list: changes.chatBans.map((v) => str(v, 80)).slice(0, 500) });
}

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  const db = adminClient();
  const { token, changes, visit, voice } = req.body || {};
  try {
    if (visit) {
      if (ID.test(visit)) await recordVisit(db, req, visit);
      return res.status(200).json({ ok: true });
    }
    if (token) {
      let session = null;
      try { session = verifyAdminToken(token); } catch {}
      if (!session) return res.status(401).json({ error: 'Admin session expired.' });
      if (voice) return res.status(200).json((await getVoice(db, String(voice))) || {});
      await adminChanges(db, changes);
      return res.status(200).json({
        interests: strip(await list(db, 'interest')),
        messages: strip(await list(db, 'msg')).reverse(),
        reports: strip(await list(db, 'report')),
        chatLog: strip(await list(db, 'chatlog')),
        chatBans: await bansOf(db),
        stats: await adminStats(db),
      });
    }
    const bearer = String(req.headers.authorization || '').replace(/^Bearer /, '');
    const { data: who } = bearer ? await db.auth.getUser(bearer) : { data: null };
    const uid = who?.user?.id;
    if (!uid) return res.status(401).json({ error: 'Please log in again.' });
    const { send, ack, view, voiceSend } = req.body || {};
    if (voice) return res.status(200).json((await getVoice(db, String(voice), uid)) || {});
    if (voiceSend) return res.status(200).json(ID.test(voiceSend.id) ? await sendVoice(db, uid, voiceSend) : { ok: false });
    if (send) return res.status(200).json({ ok: ID.test(send.id) && await quickSend(db, uid, send) });
    if (ack) {
      if (['delivered', 'seen'].includes(ack.status)) await quickAck(db, uid, (Array.isArray(ack.ids) ? ack.ids : []).filter((v) => ID.test(v)).slice(0, 50), ack.status);
      return res.status(200).json({ ok: true });
    }
    if (view) {
      const target = str(view, 80);
      if (ID.test(target) && target !== uid) {
        const id = `${target}.${uid}`;
        const old = await one(db, 'view', id);
        await save(db, 'view', { id, target, viewer: uid, count: (old?.count || 0) + 1 });
      }
      return res.status(200).json({ ok: true });
    }
    const { data: me } = await db.from('profiles').select('status').eq('id', uid).maybeSingle();
    const refused = [];
    const touched = new Set();
    if (me && me.status !== 'blocked') await memberChanges(db, uid, changes, refused, touched);
    if (me && Array.isArray(changes?.favourites)) await save(db, 'fav', { id: uid, list: changes.favourites.filter((v) => ID.test(v)).slice(0, 500) });
    await ping(touched);
    // read everything at the same time, so the answer comes back quickly
    const [interests, notifications, bans, fav] = await Promise.all([
      list(db, 'interest', (q) => q.or(`data->>senderId.eq.${uid},data->>receiverId.eq.${uid}`)),
      list(db, 'notif', (q) => q.eq('data->>userId', uid)),
      bansOf(db),
      one(db, 'fav', uid),
    ]);
    const ids = interests.map((i) => i.id);
    const messages = ids.length ? await list(db, 'msg', (q) => q.in('data->>interestId', ids)) : [];
    return res.status(200).json({
      channel: channelOf(uid),
      refused,
      interests: strip(interests),
      messages: strip(messages).reverse(),
      notifications: strip(notifications),
      chatBans: bans.includes(uid) ? [uid] : [],
      favourites: fav?.list || [],
      mine: await myNumbers(db, uid, interests),
    });
  } catch (err) {
    console.error('social error:', err);
    return res.status(500).json({ error: 'Could not load messages.' });
  }
}
