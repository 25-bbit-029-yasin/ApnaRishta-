import React, { useEffect, useRef, useState } from 'react';
import { ChatForm } from './chatVoice.jsx';
import { loadAi, saveAi, tryAi, chatAi, loadModels } from './lib/aiApi.js';

const field = 'w-full px-3.5 py-2.5 rounded-xl bg-[#FFFAFC] border border-[#E8C9D5] text-sm';
const btn = 'px-4 py-2 rounded-xl bg-[#493B42] text-white text-sm font-semibold disabled:opacity-60';

export function AiSettings({ token, notify, activity = [] }) {
  const [history, setHistory] = useState([]);
  const [models, setModels] = useState([]);
  const box = useRef(null);
  const [f, setF] = useState(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  // keep the newest message in view, like any chat (declared AFTER busy: using it earlier crashed the page)
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [history, busy]);
  useEffect(() => { loadAi(token).then((r) => (r.error ? notify(r.error, 'error') : setF({ ...r, key: '' }))); }, [token]);
  if (!f) return <p className="p-6 text-sm">Loading AI settings…</p>;
  const set = (k, v) => setF({ ...f, [k]: v });
  const values = () => ({ on: f.on, model: f.model.trim(), instructions: f.instructions, key: f.key.trim() });
  const save = async () => {
    const r = await saveAi(token, values());
    if (r.error) return notify(r.error, 'error');
    setF({ ...r, key: '' });
    notify('AI settings saved.');
  };
  const send = (e) => {
    e.preventDefault();
    const text = question.trim();
    if (!text || busy) return;
    setQuestion('');
    ask({ role: 'user', text });
  };
  const sendVoice = ({ data, mime, secs }) => {
    if (!busy) ask({ role: 'user', text: `🎤 Voice message (${secs}s)`, audio: { data, mime } });
  };
  const ask = async (message) => {
    // only the newest recording is uploaded; older ones stay in the list as a label
    const next = [...history.map(({ audio, ...m }) => m), message];
    setHistory(next);
    setBusy(true);
    const r = await chatAi(token, next, activity);
    setBusy(false);
    if (r.error) return notify(r.error, 'error');
    setHistory([...next, { role: 'model', text: r.text + (r.rules ? '\n\n✓ Watch rules updated.' : '') }]);
    if (r.rules) setF((old) => ({ ...old, instructions: r.rules }));
  };
  const fetchModels = async () => {
    const r = await loadModels(token);
    if (r.error) return notify(r.error, 'error');
    setModels(r.models);
    notify(`${r.models.length} models found. Choose one in "Model name", then Save.`);
  };
  const test = async (q) => {
    setBusy(true);
    setAnswer('Please wait…');
    const r = await tryAi(token, values(), q);
    setAnswer(r.error ? `Problem: ${r.error}` : q ? r.text : 'Test passed: the AI is replying.');
    setBusy(false);
  };
  return (
    <div className="space-y-4">
    <section className="p-6 rounded-3xl bg-white border border-[#E8C9D5] space-y-3 text-sm">
      <h3 className="font-bold">Chat with Gemini</h3>
      <div ref={box} className="h-80 overflow-y-auto space-y-2 p-3 rounded-2xl bg-[#FFFAFC] border border-[#E8C9D5]" aria-live="polite">
        {!history.length && <p className="text-[#493B42]/65">Ask anything, or say what to watch for. Save your API key below first.</p>}
        {history.map((m, i) => <p key={i} dir="auto" className={`max-w-[85%] px-3 py-2 rounded-2xl whitespace-pre-wrap break-words ${m.role === 'user' ? 'ms-auto bg-[#493B42] text-white' : 'bg-[#FFF1F5]'}`}>{m.text}</p>)}
        {busy && <p>Gemini is typing…</p>}
      </div>
      <ChatForm lang="ur" onSubmit={send} hasText={Boolean(question.trim())} onSpeech={(said) => setQuestion((v) => (v ? `${v} ${said}` : said))} onVoice={sendVoice}>
        <input dir="auto" aria-label="Message to Gemini" className={field} value={question} onChange={(e) => setQuestion(e.target.value)} />
        <button type="submit" className={btn} disabled={busy}>Send</button>
      </ChatForm>
    </section>
    <section className="p-6 rounded-3xl bg-white border border-[#E8C9D5] space-y-3 text-sm">
      <h3 className="font-bold">AI (Google Gemini)</h3>
      <label className="flex items-center gap-2"><input type="checkbox" checked={f.on} onChange={(e) => set('on', e.target.checked)} /> AI on</label>
      <label className="block">API key
        <input dir="ltr" type="password" autoComplete="off" className={field} value={f.key} placeholder={f.hasKey ? 'Key saved (type a new one to change it)' : ''} onChange={(e) => set('key', e.target.value)} />
      </label>
      <label className="block">Model name
        <input dir="ltr" list="ai-models" className={field} value={f.model} onChange={(e) => set('model', e.target.value)} />
        <datalist id="ai-models">{models.map((m) => <option key={m} value={m} />)}</datalist>
      </label>
      <label className="block">Instructions for the AI
        <textarea dir="auto" rows={5} className={field} value={f.instructions} onChange={(e) => set('instructions', e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn} onClick={save}>Save</button>
        <button type="button" className={btn} disabled={busy} onClick={() => test('')}>Test</button>
        <button type="button" className={btn} onClick={fetchModels}>Load models</button>
      </div>
      <p dir="auto" role="status" className="whitespace-pre-wrap break-words">{answer}</p>
    </section>
    </div>
  );
}
