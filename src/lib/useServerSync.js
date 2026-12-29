import { useEffect, useRef } from 'react';
import { supabase } from './supabaseClient.js';

// Live site: keeps the lists on this screen the same as the server's, every few seconds and right after a change.
// who: '' (off), a member id, or 'admin'
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const byId = (list) => new Map((list || []).map((x) => [x.id, x]));

// server copy, plus whatever changed on screen while the request was on its way
function merge(server, current, sent, atEnd) {
  const out = byId(server);
  const before = byId(sent);
  const now = byId(current);
  const added = [];
  for (const [id, item] of now) if (!same(item, before.get(id))) { if (out.has(id)) out.set(id, item); else added.push(item); }
  for (const id of before.keys()) if (!now.has(id)) out.delete(id);
  return atEnd ? [...out.values(), ...added] : [...added, ...out.values()];
}

const RANK = { sent: 0, delivered: 1, seen: 2 };
// add or update one message; a tick never goes backwards
function put(list, message) {
  const at = list.findIndex((m) => m.id === message.id);
  if (at < 0) return [...list, message];
  const old = list[at];
  const higher = (RANK[message.status] || 0) > (RANK[old.status] || 0);
  const newer = (message.editedAt || 0) > (old.editedAt || 0);
  if (!higher && !newer && !(message.deleted && !old.deleted)) return list;
  const merged = { ...old, ...message, status: higher ? message.status : old.status };
  if ((old.editedAt || 0) > (message.editedAt || 0) && !merged.deleted) Object.assign(merged, { text: old.text, edited: true, editedAt: old.editedAt });
  const next = [...list];
  next[at] = merged;
  return next;
}

// requests the member cancelled; only these are removed on the server, never something merely missing from the screen
export const cancelled = new Set();

export async function socialCall(body) {
  const token = (await supabase.auth.getSession()).data.session?.access_token || '';
  const res = await fetch('/api/social', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error('not sent');
  return res.json();
}

export function useServerSync(who, token, lists, onRefused) {
  const live = useRef(lists);
  live.current = lists;
  const known = useRef(null);
  const busy = useRef(false);
  const run = useRef(() => {});
  const owner = useRef('');
  const again = useRef(false);
  const lastRun = useRef(0);
  const flying = useRef(new Set()); // messages and ticks on their way by the short route
  const fresh = useRef(new Map()); // just sent or pushed: an older answer must not remove them

  const remember = (message) => {
    fresh.current.set(message.id, { message, at: Date.now() });
    if (known.current) known.current = { ...known.current, messages: put(known.current.messages || [], message) };
  };

  useEffect(() => {
    // another person on this browser must never see the previous one's messages
    if (owner.current !== who) {
      if (who || owner.current) for (const [, set] of Object.values(live.current)) set([]);
      known.current = null;
      flying.current.clear();
      fresh.current.clear();
      owner.current = who;
    }
    if (!who) return undefined;
    let stopped = false;
    let channel = null;
    let warned = false;
    run.current = async () => {
      if (stopped) return;
      // asked while a request is on its way: go again as soon as it is back
      if (busy.current) { again.current = true; return; }
      busy.current = true;
      again.current = false;
      lastRun.current = Date.now();
      try {
        const sent = Object.fromEntries(Object.entries(live.current).map(([name, [value]]) => [name, value]));
        const changes = {};
        if (known.current) {
          for (const [name, value] of Object.entries(sent)) {
            if (name === 'stats' || name === 'mine') continue;
            // plain lists of ids are sent whole: bans by the admin, favourites by the member
            if (name === 'chatBans' || name === 'favourites') {
              if ((who === 'admin') === (name === 'chatBans') && !same(value, known.current[name] || [])) changes[name] = value;
              continue;
            }
            const old = byId(known.current[name]);
            const changed = value.filter((x) => !same(x, old.get(x.id)) && !(name === 'messages' && flying.current.has(x.id)));
            if (changed.length) changes[name] = changed;
          }
          if (cancelled.size) changes.withdrawn = [...cancelled];
        }
        const headers = { 'Content-Type': 'application/json' };
        if (who !== 'admin') headers.Authorization = `Bearer ${(await supabase.auth.getSession()).data.session?.access_token || ''}`;
        const res = await fetch('/api/social', { method: 'POST', headers, body: JSON.stringify({ changes, token: who === 'admin' ? token : undefined, as: who === 'admin' ? undefined : who }) });
        const body = await res.json();
        if (res.status === 409 && !warned) { warned = true; onRefused(['account']); }
        if (!res.ok || stopped) return;
        (changes.withdrawn || []).forEach((id) => cancelled.delete(id));
        if (body.interests && cancelled.size) body.interests = body.interests.filter((i) => !cancelled.has(i.id));
        // instant signal from the server when the other person sends, accepts or reads something
        if (body.channel && !channel) {
          channel = supabase.channel(body.channel)
            .on('broadcast', { event: 'ping' }, () => run.current())
            // the message itself arrives here, without waiting for a check
            .on('broadcast', { event: 'msg' }, ({ payload }) => {
              if (stopped || !payload?.message) return;
              remember(payload.message);
              live.current.messages[1]((list) => put(list, payload.message));
            })
            .subscribe();
        }
        for (const [id, f] of fresh.current) if (Date.now() - f.at > 20000) fresh.current.delete(id);
        if (body.messages) body.messages = [...fresh.current.values()].reduce((all, f) => put(all, f.message), body.messages);
        if (sent.messages && flying.current.size) sent.messages = sent.messages.filter((m) => !flying.current.has(m.id));
        // lists the server does not send back to this person count as delivered once accepted
        known.current = { ...sent, ...body };
        for (const [name, [, set]] of Object.entries(live.current)) {
          if (!body[name]) continue;
          set((current) => {
            const next = name === 'stats' || name === 'mine' ? (same(current, body[name]) ? current : body[name]) : name === 'chatBans' || name === 'favourites' ? (same(current, sent[name]) ? body[name] : current) : merge(body[name], current, sent[name], name === 'messages');
            return same(next, current) ? current : next;
          });
        }
        if (body.refused?.length) onRefused(body.refused);
      } catch {} finally {
        busy.current = false;
        if (again.current && !stopped) setTimeout(() => run.current(), 50);
      }
    };
    const first = setTimeout(() => run.current(), 150);
    // the regular check is the back-up for the live signal; slower while the tab is in the background
    const timer = setInterval(() => { if (!document.hidden || Date.now() - lastRun.current >= 20000) run.current(); }, 4000);
    const back = () => { if (!document.hidden) run.current(); };
    document.addEventListener('visibilitychange', back);
    return () => {
      stopped = true; busy.current = false; clearTimeout(first); clearInterval(timer);
      document.removeEventListener('visibilitychange', back);
      if (channel) supabase.removeChannel(channel);
    };
  }, [who, token]);

  // chat takes the short route the moment something changes on screen
  const messages = lists.messages[0];
  useEffect(() => {
    if (!who || who === 'admin' || !known.current) return;
    const old = byId(known.current.messages);
    const acks = { delivered: [], seen: [] };
    for (const m of messages) {
      if (flying.current.has(m.id)) continue;
      const before = old.get(m.id);
      if (m.senderId === who && !before && m.status === 'sent') {
        flying.current.add(m.id);
        socialCall({ send: m, as: who }).then((r) => {
          if (owner.current !== who) return;
          if (r.ok) return remember(m);
          live.current.messages[1]((list) => list.filter((x) => x.id !== m.id));
          onRefused(['message']);
        }).catch(() => {}).finally(() => flying.current.delete(m.id)); // if it failed, the regular check sends it
      } else if (m.senderId !== who && before && acks[m.status] && RANK[m.status] > (RANK[before.status] || 0)) {
        acks[m.status].push(m);
      }
    }
    for (const [status, list] of Object.entries(acks)) {
      if (!list.length) continue;
      list.forEach((m) => flying.current.add(m.id));
      socialCall({ ack: { ids: list.map((m) => m.id), status }, as: who }).then(() => { if (owner.current === who) list.forEach(remember); })
        .catch(() => {}).finally(() => list.forEach((m) => flying.current.delete(m.id)));
    }
  }, [messages]);

  // send a change soon after it is made
  const values = Object.values(lists).map(([value]) => value);
  useEffect(() => {
    if (!who || !known.current) return undefined;
    const soon = setTimeout(() => run.current(), 250);
    return () => clearTimeout(soon);
  }, values);
}
