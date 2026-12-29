import React, { useState } from 'react';
import { VoiceNote } from './chatVoice.jsx';
import { visibleTo, adminEdit, adminDelete } from './lib/chatDelete.js';

const card = 'p-4 rounded-3xl bg-white border border-[#E8C9D5]';
const btn = 'px-3 py-1.5 rounded-xl text-xs font-semibold border border-[#E8C9D5] text-[#493B42] bg-white';
const dark = btn + ' !bg-[#493B42] !text-white';
const when = (iso) => new Date(iso).toLocaleString();

// Admin page: read and search member chats, edit or delete a message, keep a record of every change
export function AdminChats({ token, messages, setMessages, interests, profiles, log, setLog, adminName, notify }) {
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState(null);
  const [editing, setEditing] = useState(null); // { id, text }
  const [confirmId, setConfirmId] = useState(null);

  const name = (id) => { const p = profiles.find((x) => x.id === id); return p ? `${p.firstName} ${p.lastName}` : id; };
  const q = query.trim().toLowerCase();
  const matches = (text) => Boolean(q) && String(text || '').toLowerCase().includes(q);

  const chats = [...new Set(messages.map((m) => m.interestId))].map((id) => {
    const list = messages.filter((m) => m.interestId === id);
    const rel = interests.find((i) => i.id === id);
    const members = rel ? [rel.senderId, rel.receiverId] : [...new Set(list.map((m) => m.senderId))];
    return { id, list, members, title: members.map(name).join(' ↔ ') };
  }).reverse();
  const found = chats.filter((c) => !q || matches(c.title) || c.list.some((m) => matches(m.text)));
  const open = found.find((c) => c.id === openId) || found[0];

  const close = () => { setEditing(null); setConfirmId(null); };

  const record = (action, chat, msg, after) => setLog((prev) => [{
    id: `chatlog-${Date.now()}`, at: new Date().toISOString(), admin: adminName, action,
    messageId: msg.id, chat: chat.title, sender: name(msg.senderId), before: msg.text, after,
  }, ...prev]);

  const save = (chat, msg) => {
    const text = editing.text.trim();
    if (!text) return notify('The message cannot be empty. Use Delete instead.', 'error');
    if (text !== msg.text) {
      setMessages((prev) => adminEdit(prev, msg.id, text));
      record('edit', chat, msg, text);
      notify('Message edited.');
    }
    close();
  };

  const remove = (chat, msg) => {
    setMessages((prev) => adminDelete(prev, msg.id));
    record('delete', chat, msg, '');
    notify('Message deleted.');
    close();
  };

  return (
    <div dir="ltr" className="space-y-4">
      <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); close(); }} placeholder="Search by member name or message text"
        aria-label="Search chats" className="w-full px-4 py-3 rounded-2xl bg-white border border-[#E8C9D5] text-sm" />

      {!found.length ? <p className={card + ' text-sm'}>{chats.length ? 'No chat matches your search.' : 'No chats yet.'}</p> : (
        <div className="grid md:grid-cols-[260px_1fr] gap-4 items-start">
          <div className={card + ' space-y-2 max-h-[560px] overflow-y-auto'}>
            {found.map((c) => (
              <button key={c.id} type="button" data-admin-chat={c.id} aria-current={open.id === c.id} onClick={() => { setOpenId(c.id); close(); }}
                className={`w-full text-start px-3 py-2 rounded-xl border text-xs ${open.id === c.id ? 'bg-[#E8C9D5] border-[#493B42]/30' : 'bg-[#FFFAFC] border-[#F3E5EB]'}`}>
                <b className="block">{c.title}</b>
                <span className="text-[#493B42]/65">{c.list.length} messages</span>
              </button>
            ))}
          </div>

          <div data-admin-thread className={card + ' space-y-3 max-h-[560px] overflow-y-auto'}>
            {open.list.map((m) => {
              const hiddenBy = open.members.filter((id) => !visibleTo([m], id).length);
              return (
                <article key={m.id} data-msg={m.id} className={`p-3 rounded-2xl border space-y-2 text-sm ${matches(m.text) ? 'border-[#D6336C] bg-[#FFF1F5]' : 'border-[#F3E5EB] bg-[#FFFAFC]'}`}>
                  <p className="text-xs"><b>{name(m.senderId)}</b> <span className="text-[#493B42]/60">{m.time}</span></p>
                  {editing?.id === m.id ? (
                    <textarea dir="auto" autoFocus rows={3} value={editing.text} onChange={(e) => setEditing({ id: m.id, text: e.target.value })}
                      aria-label="Edit message" className="w-full px-3 py-2 rounded-xl bg-white border border-[#E8C9D5] text-sm" />
                  ) : m.deleted ? (
                    <p className="italic text-[#493B42]/55">{m.deletedByAdmin ? 'Deleted by admin' : 'Deleted for everyone by the member'}</p>
                  ) : (
                    <>
                      {m.voice ? <VoiceNote message={m} token={token} /> : <p dir="auto" className="break-words whitespace-pre-wrap">{m.text}</p>}
                      {m.originalText && <p dir="auto" className="text-xs text-[#493B42]/60">Before editing: {m.originalText}</p>}
                    </>
                  )}
                  {m.editedByAdmin && !m.deleted && <p className="text-[11px] font-semibold text-[#8C5869]">Edited by admin</p>}
                  {hiddenBy.length > 0 && <p className="text-[11px] text-[#493B42]/60">Removed from own screen by: {hiddenBy.map(name).join(', ')}</p>}
                  {!m.deleted && (
                    <div className="flex flex-wrap gap-2">
                      {editing?.id === m.id ? (
                        <>
                          <button type="button" className={dark} onClick={() => save(open, m)}>Save</button>
                          <button type="button" className={btn} onClick={close}>Cancel</button>
                        </>
                      ) : confirmId === m.id ? (
                        <>
                          <button type="button" className={btn + ' !bg-[#B3261E] !text-white'} onClick={() => remove(open, m)}>Yes, delete for both</button>
                          <button type="button" className={btn} onClick={close}>Cancel</button>
                        </>
                      ) : (
                        <>
                          {!m.voice && <button type="button" className={btn} onClick={() => { setConfirmId(null); setEditing({ id: m.id, text: m.text }); }}>Edit</button>}
                          <button type="button" className={btn + ' !text-[#B3261E]'} onClick={() => { setEditing(null); setConfirmId(m.id); }}>Delete</button>
                        </>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}

      <section data-admin-log className={card + ' space-y-3 text-sm'}>
        <h3 className="font-bold">Change record</h3>
        {!log.length && <p className="text-xs text-[#493B42]/65">No changes yet.</p>}
        <div className="space-y-2 max-h-[360px] overflow-y-auto">
          {log.map((l) => (
            <div key={l.id} className="p-3 rounded-xl border border-[#F3E5EB] bg-[#FFFAFC] space-y-1 text-xs">
              <p><b>{l.admin}</b> {l.action === 'edit' ? 'edited' : 'deleted'} a message by <b>{l.sender}</b></p>
              <p className="text-[#493B42]/60">{when(l.at)} • {l.chat}</p>
              <p dir="auto" className="break-words">Before: {l.before}</p>
              {l.action === 'edit' && <p dir="auto" className="break-words">After: {l.after}</p>}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
