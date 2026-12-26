import React, { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { SiteLinks } from './siteLinks.jsx';
import { EXTRA_TYPES } from './lib/site.js';

const field = 'w-full px-3.5 py-2.5 rounded-xl bg-[#FFFAFC] border border-[#E8C9D5] text-sm';
const FIELDS = [
  ['email', 'showEmail', 'dockEmail', 'Email address (opens Gmail)', 'name@example.com'],
  ['phone', 'showPhone', 'dockPhone', 'Contact number(s) — separate multiple with commas', '03446348430, 03001234567'],
  ['whatsapp', 'showWhatsapp', 'dockWhatsapp', 'WhatsApp number', '03446348430'],
  ['instagram', 'showInstagram', 'dockInstagram', 'Instagram link', 'https://www.instagram.com/yourname'],
];

export function SiteSettings({ site, onSave, notify }) {
  const [f, setF] = useState(site);
  const [busy, setBusy] = useState(false);
  useEffect(() => setF(site), [site]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const result = await onSave(f);
    setBusy(false);
    if (result.error) return notify(result.error, 'error');
    setF(result.site);
    notify('Site settings saved.');
  };

  const toggleFlag = async (flagKey, label) => {
    const next = { ...f, [flagKey]: f[flagKey] === false };
    setF(next);
    setBusy(true);
    const result = await onSave(next);
    setBusy(false);
    if (result.error) return notify(result.error, 'error');
    setF(result.site);
    notify(`${label} ${next[flagKey] ? 'shown' : 'hidden'}.`);
  };

  return (
    <form onSubmit={submit} className="p-6 rounded-3xl bg-white border border-[#E8C9D5] space-y-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold">Contact Channels & Visibility</h3>
          <p className="text-xs text-[#493B42]/70">
            Show or hide each contact separately on the Contact Us page and in the floating Side Dock. Enter multiple phone numbers separated by commas.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold text-[#493B42]/65">Preview:</span>
          <SiteLinks site={f} variant="card" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {FIELDS.map(([key, pageKey, dockKey, label, hint]) => {
          const pageVisible = f[pageKey] !== false;
          const dockVisible = f[dockKey] !== false;
          return (
            <div key={key} className="p-3.5 rounded-2xl bg-[#FFFAFC] border border-[#F3E5EB] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#493B42]">{label}</span>
              </div>

              <input
                dir="ltr"
                name={key}
                className={field}
                value={f[key] ?? ''}
                placeholder={hint}
                onChange={(e) => setF({ ...f, [key]: e.target.value })}
              />

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => toggleFlag(pageKey, 'Contact Us item')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                    pageVisible
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}
                >
                  {pageVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  <span>Contact Page: {pageVisible ? 'Shown' : 'Hidden'}</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => toggleFlag(dockKey, 'Side Dock item')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                    dockVisible
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}
                >
                  {dockVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  <span>Side Dock: {dockVisible ? 'Shown' : 'Hidden'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold">Contact Us forms:</span>
        {[['showMailForm', 'Email form'], ['showWaForm', 'WhatsApp form']].map(([key, name]) => (
          <button key={key} type="button" disabled={busy} onClick={() => toggleFlag(key, name)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${f[key] !== false ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'}`}>
            {f[key] !== false ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {name}: {f[key] !== false ? 'Shown' : 'Hidden'}
          </button>
        ))}
      </div>

      <div className="p-3.5 rounded-2xl bg-[#FFFAFC] border border-[#F3E5EB] space-y-2">
        <span className="text-xs font-semibold">More icons in the side dock</span>
        {(f.extraLinks || []).map((link, i) => {
          const change = (patch) => setF({ ...f, extraLinks: f.extraLinks.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
          return (
            <div key={i} className="flex flex-wrap gap-2">
              <select aria-label="Icon" value={link.type} onChange={(e) => change({ type: e.target.value })} className="px-3 py-2 rounded-xl bg-white border border-[#E8C9D5]">
                {Object.entries(EXTRA_TYPES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
              </select>
              <input dir="ltr" aria-label="Icon link" value={link.url} onChange={(e) => change({ url: e.target.value })} placeholder="https://..." className={`${field} flex-1 min-w-40 !w-auto`} />
              <button type="button" onClick={() => setF({ ...f, extraLinks: f.extraLinks.filter((_, j) => j !== i) })} className="px-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">Remove</button>
            </div>
          );
        })}
        <button type="button" onClick={() => setF({ ...f, extraLinks: [...(f.extraLinks || []), { type: 'facebook', url: '' }] })} className="px-3 py-2 rounded-xl bg-[#FFF1F5] border border-[#E8C9D5] text-xs font-semibold">+ Add icon</button>
        <p className="text-[11px] text-[#493B42]/65">Press Save after adding or removing. Email, call, WhatsApp and Instagram are removed with their “Side Dock” button above.</p>
      </div>

      <button
        type="submit"
        disabled={busy}
        className="px-5 py-2.5 rounded-xl bg-[#493B42] text-white font-semibold disabled:opacity-60"
      >
        {busy ? 'Please wait…' : 'Save'}
      </button>
    </form>
  );
}

export function Switch({ label, checked, onChange }) {
  return (
    <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer select-none">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="w-4 h-4 accent-[#493B42]" />
      {label}
    </label>
  );
}
