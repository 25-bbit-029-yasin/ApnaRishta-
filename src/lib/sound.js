// Message tones made in the browser, so no sound files are needed.
import { useEffect } from 'react';

let audio = null;

// browsers only allow sound after the visitor has touched the page once
export function useSoundUnlock() {
  useEffect(() => {
    const unlock = () => {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      audio ||= new Audio();
      if (audio.state !== 'running') audio.resume().catch(() => {});
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  }, []);
}

// each note: [start pitch, end pitch, delay, length, loudness]
const TONES = {
  sent: [[520, 760, 0, 0.12, 0.12]], // my own message goes: a soft pop
  open: [[1500, 1200, 0, 0.07, 0.08]], // received while that chat is open: a light tick
  alert: [[880, 880, 0, 0.3, 0.11], [1760, 1760, 0, 0.12, 0.018], [1318.5, 1318.5, 0.13, 0.5, 0.1], [2637, 2637, 0.13, 0.18, 0.014]], // received, chat closed: two gentle bells
};

export function playTone(kind) {
  if (kind === 'alert') navigator.vibrate?.(120);
  if (!audio || audio.state !== 'running') return;
  for (const [from, to, delay, length, loud] of TONES[kind]) {
    const note = audio.createOscillator();
    const volume = audio.createGain();
    const at = audio.currentTime + delay;
    note.type = 'sine';
    note.frequency.setValueAtTime(from, at);
    note.frequency.exponentialRampToValueAtTime(to, at + length);
    volume.gain.setValueAtTime(0.0001, at);
    volume.gain.exponentialRampToValueAtTime(loud, at + 0.008);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + length);
    note.connect(volume).connect(audio.destination);
    note.start(at);
    note.stop(at + length);
  }
}
