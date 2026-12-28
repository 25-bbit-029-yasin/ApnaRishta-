// Member photos are painted onto a canvas instead of an <img>, so the browser has
// no picture address to open and offers no "Save image" or "Copy image".
import React, { useEffect, useRef } from 'react';

const loaded = new Map(); // kept in memory only, gone when the tab is closed

function load(src) {
  if (!loaded.has(src)) {
    const job = (async () => {
      let url = src;
      if (src.startsWith('/api/photo')) {
        const res = await fetch(src, { headers: { 'x-ar-photo': '1' } });
        if (!res.ok) throw new Error('photo');
        url = URL.createObjectURL(await res.blob());
      }
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        return img;
      } finally {
        if (url !== src) URL.revokeObjectURL(url);
      }
    })();
    job.catch(() => loaded.delete(src));
    loaded.set(src, job);
  }
  return loaded.get(src);
}

export function Photo({ src, alt = '', className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    let live = true;
    load(src).then((img) => {
      const canvas = ref.current;
      if (!live || !canvas) return;
      canvas.width = img.naturalWidth || 300;
      canvas.height = img.naturalHeight || 300;
      const pen = canvas.getContext('2d');
      pen.drawImage(img, 0, 0, canvas.width, canvas.height);
    }).catch(() => {});
    return () => { live = false; };
  }, [src]);
  return <canvas ref={ref} role="img" aria-label={alt} className={`safe-photo ${className}`} />;
}

// no right-click menu (mouse, two-finger or Control-click on a Mac), dragging or Ctrl/Cmd+S;
// typing boxes keep their menu so members can still paste
export function useImageGuard() {
  useEffect(() => {
    const menu = (e) => { if (!e.target.closest?.('input, textarea')) e.preventDefault(); };
    const drag = (e) => { if (/^(IMG|CANVAS)$/.test(e.target.nodeName)) e.preventDefault(); };
    const keys = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') e.preventDefault(); };
    document.addEventListener('contextmenu', menu);
    document.addEventListener('dragstart', drag);
    document.addEventListener('keydown', keys);
    return () => {
      document.removeEventListener('contextmenu', menu);
      document.removeEventListener('dragstart', drag);
      document.removeEventListener('keydown', keys);
    };
  }, []);
}
