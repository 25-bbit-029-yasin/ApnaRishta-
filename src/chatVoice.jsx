// Voice messages (record and play) and typing by voice.
import React, { useEffect, useRef, useState } from 'react';
import { socialCall } from './lib/useServerSync.js';

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const Mic = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </svg>
);
const LANGS = { ur: ['ur-PK', 'اردو'], hi: ['hi-IN', 'हिं'], en: ['en-US', 'EN'] };

export function VoiceNote({ message, token }) {
  const [src, setSrc] = useState(message.voice.src || '');
  const [state, setState] = useState('');
  const open = async () => {
    setState('…');
    try {
      const r = await socialCall({ voice: message.id, ...(token && { token }) });
      if (!r.data) throw new Error('missing');
      setSrc(`data:${r.mime};base64,${r.data}`);
    } catch {
      setState('Could not load, tap again');
    }
  };
  if (src) return <audio data-voice src={src} controls autoPlay={!message.voice.src} controlsList="nodownload" className="max-w-full w-52 h-9" />;
  return (
    <button type="button" data-voice onClick={open} className="inline-flex items-center gap-2 font-semibold">
      <span className="w-7 h-7 rounded-full bg-[#493B42] text-white inline-flex items-center justify-center text-[10px]">▶</span>
      Voice message {clock(message.voice.secs)} {state}
    </button>
  );
}

// the typing row: speak-to-type on the left; a record button while the box is empty, otherwise Send
export function ChatForm({ lang, onSubmit, hasText, editing, onSpeech, onVoice, children }) {
  const [box, send] = React.Children.toArray(children);
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const canRecord = Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
  const [speech, setSpeech] = useState(() => (LANGS[lang] ? lang : 'en'));
  const [listening, setListening] = useState(false);
  const [seconds, setSeconds] = useState(-1); // -1 = not recording
  const [problem, setProblem] = useState('');
  const listener = useRef(null);
  const recorder = useRef(null);
  const keep = useRef(false);

  const stopRecording = (sendIt) => {
    keep.current = sendIt;
    if (recorder.current?.state === 'recording') recorder.current.stop();
  };
  useEffect(() => () => { keep.current = false; listener.current?.abort(); if (recorder.current?.state === 'recording') recorder.current.stop(); }, []);
  useEffect(() => {
    if (seconds < 0) return undefined;
    if (seconds >= 60) { stopRecording(true); return undefined; }
    const timer = setTimeout(() => setSeconds((s) => (s < 0 ? s : s + 1)), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  const record = async () => {
    setProblem('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // mp4 plays on both Android and iPhone where the browser can record it
      const type = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4'].find((m) => MediaRecorder.isTypeSupported(m));
      const rec = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 24000 });
      const parts = [];
      const started = Date.now();
      rec.ondataavailable = (e) => parts.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        setSeconds(-1);
        if (!keep.current) return;
        const mime = (rec.mimeType || 'audio/webm').split(';')[0];
        const reader = new FileReader();
        reader.onload = () => onVoice({ data: String(reader.result).split(',')[1], mime, secs: Math.max(1, Math.round((Date.now() - started) / 1000)) });
        reader.readAsDataURL(new Blob(parts, { type: mime }));
      };
      recorder.current = rec;
      rec.start();
      setSeconds(0);
    } catch {
      setProblem('Allow the microphone for this site to send voice messages.');
    }
  };

  const speak = () => {
    setProblem('');
    if (listening) return listener.current?.stop();
    const hear = new Recognition();
    hear.lang = LANGS[speech][0];
    hear.onresult = (e) => onSpeech(Array.from(e.results).slice(e.resultIndex).map((r) => r[0].transcript).join(' ').trim());
    hear.onerror = (e) => { if (e.error === 'not-allowed') setProblem('Allow the microphone for this site to type by voice.'); };
    hear.onend = () => setListening(false);
    listener.current = hear;
    hear.start();
    setListening(true);
  };
  const nextLang = () => { const all = Object.keys(LANGS); setSpeech(all[(all.indexOf(speech) + 1) % all.length]); listener.current?.stop(); };

  return (
    <form onSubmit={onSubmit} className="shrink-0 space-y-1">
      {problem && <p className="text-[11px] text-rose-700 px-2">{problem}</p>}
      {seconds >= 0 ? (
        <div data-recording className="flex items-center gap-2">
          <p className="flex-1 px-4 py-3 rounded-full bg-white border border-rose-300 text-sm"><span className="text-rose-600">●</span> {clock(seconds)}</p>
          <button type="button" onClick={() => stopRecording(false)} className="px-4 h-12 rounded-full border border-[#E8C9D5] bg-white text-xs font-semibold">Cancel</button>
          <button type="button" data-voice-send onClick={() => stopRecording(true)} className="px-5 h-12 rounded-full bg-[#493B42] text-white text-xs font-semibold">Send</button>
        </div>
      ) : (
        <div className="flex gap-1.5 items-center">
          {Recognition && (
            <div className="flex flex-col items-center shrink-0">
              <button type="button" data-speak onClick={speak} aria-label="Type by voice" title="Type by voice"
                className={`w-9 h-9 rounded-full border flex items-center justify-center ${listening ? 'bg-rose-600 text-white border-rose-600 animate-pulse' : 'bg-white border-[#E8C9D5] text-[#493B42]'}`}>
                <span className="text-[11px] font-bold">Aa</span><Mic className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={nextLang} className="text-[10px] font-bold text-[#8C5869]">{LANGS[speech][1]} ⇄</button>
            </div>
          )}
          {box}
          {canRecord && !hasText && !editing ? (
            <button type="button" data-record onClick={record} aria-label="Record voice message" title="Record voice message"
              className="w-12 h-12 shrink-0 rounded-full bg-[#493B42] hover:bg-[#6F4757] text-white flex items-center justify-center"><Mic /></button>
          ) : send}
        </div>
      )}
    </form>
  );
}
