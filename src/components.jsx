import { Children, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Search, Check } from 'lucide-react';

// Keeps a component defined inside App from being remounted (and losing its state) on every App render.
function useStableComponent(render) {
  const ref = useRef(render);
  ref.current = render;
  const [Stable] = useState(() => function StableView(props) { return ref.current(props); });
  return Stable;
}

function GlassPopup({ anchorRef, open, onClose, minWidth = 230, children }) {
  const boxRef = useRef(null);
  const [pos, setPos] = useState(null);
  useLayoutEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const r = anchorRef.current.getBoundingClientRect();
      const width = Math.min(Math.max(r.width, minWidth), window.innerWidth - 16);
      const rtl = document.documentElement.dir === 'rtl';
      const left = Math.max(8, Math.min(rtl ? r.left : r.right - width, window.innerWidth - width - 8));
      const below = window.innerHeight - r.bottom - 16;
      const up = below < 220 && r.top > below;
      setPos({ left, width, maxHeight: Math.min(340, up ? r.top - 16 : below), ...(up ? { bottom: window.innerHeight - r.top + 8 } : { top: r.bottom + 8 }) });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [open, anchorRef, minWidth]);
  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => { if (!boxRef.current?.contains(e.target) && !anchorRef.current?.contains(e.target)) onClose(); };
    const esc = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', esc); };
  }, [open, onClose, anchorRef]);
  if (!open || !pos) return null;
  return createPortal(
    <div ref={boxRef} className="glass-pop" style={pos} dir={document.documentElement.dir}>{children}</div>,
    document.body
  );
}

// Drop-in replacement for <select>: same props and <option> children.
function GlassSelect({ value, onChange, children, className = '', disabled }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const options = Children.toArray(children).flat().filter(Boolean).map((o) => ({
    value: o.props.value ?? o.props.children, label: o.props.children,
  }));
  const current = options.find((o) => String(o.value) === String(value));
  return (
    <>
      <button ref={ref} type="button" disabled={disabled} aria-expanded={open} onClick={() => setOpen((v) => !v)}
        className={`${className} flex items-center justify-between gap-2 text-start disabled:opacity-60`}>
        <span className="truncate">{current?.label ?? value}</span>
        <ChevronDown className="w-4 h-4 shrink-0" />
      </button>
      <GlassPopup anchorRef={ref} open={open} onClose={() => setOpen(false)} minWidth={190}>
        {options.map((o) => (
          <button key={o.value} type="button" className={`glass-option ${String(o.value) === String(value) ? 'is-selected' : ''}`}
            onClick={() => { onChange({ target: { value: String(o.value) } }); setOpen(false); }}>
            <span>{o.label}</span>
          </button>
        ))}
      </GlassPopup>
    </>
  );
}

function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = 'Select...',
  searchPlaceholder = 'Type to search...',
  noMatchText = 'No matching option found',
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef(null);


  const normalizedOptions = useMemo(
    () =>
      options.map((opt) =>
        typeof opt === 'string' ? { value: opt, label: opt } : opt
      ),
    [options]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return normalizedOptions;
    return normalizedOptions.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.value.toLowerCase().includes(q)
    );
  }, [normalizedOptions, query]);

  const selectedLabel =
    normalizedOptions.find((o) => o.value === value)?.label || value || placeholder;

  return (
    <div ref={containerRef} className={`relative ${open ? 'z-[100]' : 'z-10'}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((o) => !o)}
        style={{ backgroundColor: '#FFFFFF' }}
        className={`w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E8C9D5] text-[#493B42] text-sm flex items-center justify-between gap-2 focus:outline-none focus:ring-2 focus:ring-[#E8C9D5] shadow-2xs ${
          disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:border-[#493B42]/40'
        }`}
      >
        <span className="truncate text-start font-medium">{selectedLabel}</span>
        <ChevronDown className="w-4 h-4 text-[#493B42] shrink-0" />
      </button>

      <GlassPopup anchorRef={containerRef} open={open} onClose={() => setOpen(false)}>
        <input type="text" autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={searchPlaceholder}
          className="w-full px-3 py-2 mb-1 rounded-xl bg-white/70 border border-[#E8C9D5] text-xs focus:outline-none" />
        {filtered.length === 0 ? <p className="text-xs text-center py-3">{noMatchText}</p> : filtered.map((opt) => (
          <button key={opt.value} type="button" className={`glass-option ${opt.value === value ? 'is-selected' : ''}`}
            onClick={() => { onChange(opt.value); setOpen(false); setQuery(''); }}>
            <span className="truncate">{opt.label}</span>
            {opt.value === value && <Check className="w-3.5 h-3.5 shrink-0" />}
          </button>
        ))}
      </GlassPopup>
    </div>
  );
}

// ============================================================================
// 7. BESPOKE LUXURY VECTOR BRAND LOGO (DYNAMICALLY TRANSLATED, NON-REDIRECTING)
// ============================================================================

function BrandEmblem({ t }) {
  return (
    <div
      className="flex items-center gap-1.5 sm:gap-3 select-none cursor-default min-w-0"
      aria-label={t.brand}
    >
      <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" className="w-9 h-9 sm:w-11 sm:h-11 shrink-0 rounded-xl sm:rounded-2xl shadow-[0_6px_14px_rgba(111,71,87,0.35)]" />
      <div>
        <span className="brand-shine font-extrabold text-[15px] sm:text-xl tracking-tight block leading-tight whitespace-nowrap">
          {t.brand}
        </span>
        <p className="text-[10px] text-[#493B42]/75 hidden sm:block tracking-wide">
          {t.tagline}
        </p>
      </div>
    </div>
  );
}

// ============================================================================
// 8. MAIN APPLICATION COMPONENT
// ============================================================================

export { SearchableSelect, BrandEmblem, GlassPopup, GlassSelect, useStableComponent };

// state kept in localStorage and shared live between open tabs of the site
// shared = false: the list lives only in memory. The live site keeps these on the server, and two accounts
// (or the admin) open in one browser must not overwrite each other through the browser's storage.
export function useSyncedState(key, initial, shared = true) {
  const [value, setValue] = useState(() => {
    try {
      if (!shared) { localStorage.removeItem(key); return initial; }
      const saved = localStorage.getItem(key);
      if (saved) return JSON.parse(saved);
    } catch {}
    return initial;
  });
  useEffect(() => {
    if (!shared) return;
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  }, [key, value]);
  useEffect(() => {
    if (!shared) return undefined;
    const onStorage = (e) => {
      if (e.key !== key || !e.newValue) return;
      setValue((prev) => (JSON.stringify(prev) === e.newValue ? prev : JSON.parse(e.newValue)));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [key]);
  return [value, setValue];
}
