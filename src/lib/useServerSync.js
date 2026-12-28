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

export function useServerSync(who, token, lists, onRefused) {
  const live = useRef(lists);
  live.current = lists;
  const known = useRef(null);
  const busy = useRef(false);
  const run = useRef(() => {});
  const owner = useRef('');
  const again = useRef(false);
  const lastRun = useRef(0);

  useEffect(() => {
    // another person on this browser must never see the previous one's messages
    if (owner.current !== who) {
      if (who || owner.current) for (const [, set] of Object.values(live.current)) set([]);
      known.current = null;
      owner.current = who;
    }
    if (!who) return undefined;
    let stopped = false;
    let channel = null;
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
            if (name === 'stats') continue;
            // plain lists of ids are sent whole: bans by the admin, favourites by the member
            if (name === 'chatBans' || name === 'favourites') {
              if ((who === 'admin') === (name === 'chatBans') && !same(value, known.current[name] || [])) changes[name] = value;
              continue;
            }
            const old = byId(known.current[name]);
            const changed = value.filter((x) => !same(x, old.get(x.id)));
            if (changed.length) changes[name] = changed;
          }
          const kept = byId(sent.interests);
          const gone = (known.current.interests || []).filter((i) => !kept.has(i.id)).map((i) => i.id);
          if (gone.length) changes.withdrawn = gone;
        }
        const headers = { 'Content-Type': 'application/json' };
        if (who !== 'admin') headers.Authorization = `Bearer ${(await supabase.auth.getSession()).data.session?.access_token || ''}`;
        const res = await fetch('/api/social', { method: 'POST', headers, body: JSON.stringify({ changes, token: who === 'admin' ? token : undefined }) });
        const body = await res.json();
        if (!res.ok || stopped) return;
        // instant signal from the server when the other person sends, accepts or reads something
        if (body.channel && !channel) channel = supabase.channel(body.channel).on('broadcast', { event: 'ping' }, () => run.current()).subscribe();
        // lists the server does not send back to this person count as delivered once accepted
        known.current = { ...sent, ...body };
        for (const [name, [, set]] of Object.entries(live.current)) {
          if (!body[name]) continue;
          set((current) => {
            const next = name === 'stats' ? body[name] : name === 'chatBans' || name === 'favourites' ? (same(current, sent[name]) ? body[name] : current) : merge(body[name], current, sent[name], name === 'messages');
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

  // send a change soon after it is made
  const values = Object.values(lists).map(([value]) => value);
  useEffect(() => {
    if (!who || !known.current) return undefined;
    const soon = setTimeout(() => run.current(), 100);
    return () => clearTimeout(soon);
  }, values);
}
