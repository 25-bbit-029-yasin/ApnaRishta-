import React from 'react';
import { Heart } from 'lucide-react';
import { Photo } from './photo.jsx';
import { Switch } from './siteSettings.jsx';

// couples are chosen by the admin; phone numbers and e-mails are never shown here
export function StoryCards({ t, people, blank }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
      {people.map((p) => (
        <article key={p.id} data-story className="rounded-3xl overflow-hidden bg-white border border-[#E8C9D5] shadow-sm">
          <Photo src={p.photoUrl || blank} alt="" className="w-full h-44 object-cover object-top" />
          <div className="p-3 space-y-1">
            <h3 className="font-bold text-sm text-[#493B42]">{p.firstName}</h3>
            <p className="text-[11px] text-[#493B42]/70">{p.city}</p>
            <p className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700"><Heart className="w-3 h-3 fill-current" />{t.doneBadge}</p>
          </div>
        </article>
      ))}
    </div>
  );
}

// ticks belong to one "done": if the member becomes available again, they no longer apply
export const storyFlags = (site, p) => {
  const flags = site.stories?.[p.id];
  return p.rishtaDone && flags && (flags.doneAt || 0) === (p.doneAt || 0) ? flags : {};
};

export function AdminStories({ site, onSave, profiles, onDelete, notify }) {
  const done = profiles.filter((p) => p.rishtaDone);
  const save = async (next, message) => {
    const result = await onSave(next);
    notify(result.error || message, result.error ? 'error' : 'success');
  };
  const mark = (p, change) => save({ ...site, stories: { ...site.stories, [p.id]: { ...storyFlags(site, p), ...change, doneAt: p.doneAt || 0 } } }, 'Saved.');
  return (
    <div className="p-6 rounded-3xl bg-white border border-[#E8C9D5] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-bold text-base">Success stories ({done.length} rishta done)</h2>
        <Switch label="Show the Success Stories page on the website" checked={site.showStories !== false}
          onChange={(v) => save({ ...site, showStories: v }, v ? 'Page is now visible.' : 'Page is now hidden.')} />
      </div>
      <p className="text-xs text-[#493B42]/70">Members who press “My Rishta is done” appear here. Ask the member before showing their name and photo.</p>
      {!done.length && <p className="text-sm">No rishta is marked done yet.</p>}
      {done.map((p) => (
        <div key={p.id} data-admin-story className="flex flex-wrap items-center gap-3 p-3 rounded-2xl bg-[#FFFAFC] border border-[#F3E5EB]">
          <span className="font-semibold text-sm me-auto">{p.firstName} {p.lastName} · {p.city}</span>
          <Switch label="Success Stories page" checked={Boolean(storyFlags(site, p).page)} onChange={(v) => mark(p, { page: v })} />
          <Switch label="Home page" checked={Boolean(storyFlags(site, p).home)} onChange={(v) => mark(p, { home: v })} />
          <button type="button" onClick={() => mark(p, { page: true, home: true })} className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">Add to both</button>
          <button type="button" onClick={() => mark(p, { page: false, home: false })} className="px-3 py-1.5 rounded-xl bg-[#FFF1F5] border border-[#E8C9D5] text-xs font-semibold">Remove from both</button>
          <button type="button" onClick={() => onDelete(p)} className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">Remove profile</button>
        </div>
      ))}
    </div>
  );
}
