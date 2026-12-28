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

// [pitch, start, length]
const TONES = { soft: [[660, 0, 0.1], [880, 0.08, 0.14]], ring: [[784, 0, 0.18], [1047, 0.16, 0.22], [784, 0.45, 0.18], [1047, 0.61, 0.3]] };

export function playTone(kind) {
  if (kind === 'ring') navigator.vibrate?.(200);
  if (!audio || audio.state !== 'running') return;
  for (const [pitch, start, length] of TONES[kind]) {
    const note = audio.createOscillator();
    const volume = audio.createGain();
    const at = audio.currentTime + start;
    note.type = 'sine';
    note.frequency.value = pitch;
    volume.gain.setValueAtTime(0.0001, at);
    volume.gain.exponentialRampToValueAtTime(kind === 'soft' ? 0.08 : 0.16, at + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + length);
    note.connect(volume).connect(audio.destination);
    note.start(at);
    note.stop(at + length);
  }
}
