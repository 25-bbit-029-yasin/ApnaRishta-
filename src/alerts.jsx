import React, { useState } from 'react';

const btn = 'px-4 py-2 rounded-xl text-xs font-semibold border border-[#E8C9D5] text-[#493B42] bg-white';

export function AdminAlerts({ alerts, profiles, chatBans, onDismiss, onAction, onUnban }) {
  const [open, setOpen] = useState(null);
  const name = (id) => { const p = profiles.find((x) => x.id === id); return p ? `${p.firstName} ${p.lastName}` : id; };
  return (
    <div className="space-y-4">
      {!alerts.length && <p className="p-6 rounded-3xl bg-white border border-[#E8C9D5] text-sm">No alerts yet. Blocked messages will appear here.</p>}
      {alerts.map((a) => (
        <article key={a.id} className="p-5 rounded-3xl bg-white border border-[#E8C9D5] space-y-3 text-sm">
          <p><b>{a.fromName}</b> tried to send to <b>{a.toName}</b></p>
          <p className="text-xs text-[#493B42]/65">{new Date(a.at).toLocaleString()}</p>
          <p dir="auto" className="p-3 rounded-xl bg-[#FFF1F5] break-words whitespace-pre-wrap">{a.text}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn + ' !bg-[#493B42] !text-white'} aria-expanded={open === a.id} onClick={() => setOpen(open === a.id ? null : a.id)}>Action</button>
            <button type="button" className={btn} onClick={() => onDismiss(a.id)}>Ignore</button>
            <button type="button" className={btn} onClick={() => onDismiss(a.id)}>OK</button>
          </div>
          {open === a.id && (
            <div className="flex flex-wrap gap-2">
              {[['warn', 'Send warning'], ['ban', 'Close chat'], ['suspend', 'Suspend account']].map(([kind, label]) => (
                <button key={kind} type="button" className={btn} onClick={() => onAction(a, kind)}>{label}</button>
              ))}
            </div>
          )}
        </article>
      ))}
      {chatBans.length > 0 && (
        <section className="p-5 rounded-3xl bg-white border border-[#E8C9D5] space-y-2 text-sm">
          <h3 className="font-bold">Members with closed chat</h3>
          {chatBans.map((id) => (
            <div key={id} className="flex items-center justify-between gap-2">
              <span>{name(id)}</span>
              <button type="button" className={btn} onClick={() => onUnban(id)}>Reopen chat</button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
