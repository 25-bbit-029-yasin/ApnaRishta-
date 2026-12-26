import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpRight, Mail, Phone } from 'lucide-react';
import { FaFacebookF, FaYoutube, FaTiktok, FaTelegram } from 'react-icons/fa6';
import { Globe, MessagesSquare } from 'lucide-react';
import { parsePhones, phoneDigits, EXTRA_TYPES } from './lib/site.js';

const EXTRA_ICONS = { facebook: [FaFacebookF, '#1877F2'], youtube: [FaYoutube, '#E02020'], tiktok: [FaTiktok, '#111111'], telegram: [FaTelegram, '#229ED9'], website: [Globe, '#493B42'] };

function WhatsAppIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12.04 2C6.51 2 2 6.5 2 12.02c0 1.97.57 3.88 1.65 5.52L2.55 22l4.59-1.08A10.02 10.02 0 0 0 12.04 22C17.56 22 22 17.5 22 11.98 22 6.5 17.56 2 12.04 2Zm5.84 14.23c-.25.7-1.45 1.34-2.01 1.41-.51.07-1.15.1-1.85-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.61-1.21-3.07 0-1.46.76-2.18 1.03-2.48.27-.3.59-.38.79-.38h.57c.18 0 .43-.07.67.51.25.6.85 2.07.92 2.22.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.38-.45.51-.15.15-.3.31-.13.61.17.3.77 1.27 1.66 2.06 1.14 1.02 2.1 1.34 2.4 1.49.3.15.47.12.65-.07.18-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.35.08.13.08.73-.17 1.43Z" />
    </svg>
  );
}

function InstagramIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

const CARD_COPY = {
  en: {
    phoneTitle: 'Call Us',
    phoneDesc: 'Reach our support team directly on the numbers below.',
    whatsappTitle: 'WhatsApp',
    whatsappDesc: 'Quick help for profiles and family inquiries.',
    whatsappCta: 'Chat on WhatsApp',
    emailTitle: 'Email',
    emailDesc: 'Write to us or click to open directly in Gmail.',
    emailCta: 'Open in Gmail',
    instagramTitle: 'Instagram',
    instagramDesc: 'Follow updates and community highlights.',
    instagramCta: 'Visit Instagram',
  },
  ur: {
    phoneTitle: 'فون کال',
    phoneDesc: 'نیچے دیے گئے نمبرز پر ہماری سپورٹ ٹیم سے بات کریں۔',
    whatsappTitle: 'واٹس ایپ',
    whatsappDesc: 'پروفائل اور خاندانی رہنمائی کے لیے فوری رابطہ۔',
    whatsappCta: 'واٹس ایپ پر چیٹ کریں',
    emailTitle: 'ای میل',
    emailDesc: 'ہمیں ای میل کریں یا براہِ راست جی میل کھولیں۔',
    emailCta: 'جی میل کھولیں',
    instagramTitle: 'انسٹاگرام',
    instagramDesc: 'تازہ اپ ڈیٹس کے لیے فالو کریں۔',
    instagramCta: 'انسٹاگرام دیکھیں',
  },
};

// Contact channels:
// - variant="cards": Five-Star-inspired stacked cards (shows multiple phone numbers & written email; WhatsApp icon+CTA)
// - variant="card": compact icon-only pill box (used in Admin preview)
// - variant="inline": compact icon-only links (used in Footer)
export function SiteLinks({ site = {}, lang = 'en', className = '', variant = 'inline' }) {
  const outside = { target: '_blank', rel: 'noopener noreferrer' };
  const copy = CARD_COPY[lang] || CARD_COPY.en;

  const phones = parsePhones(site.phone);
  const emailHref = site.email
    ? `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(site.email)}`
    : '';
  const phoneHref = phones[0] ? `tel:+${phoneDigits(phones[0])}` : '';
  const waHref = site.whatsapp ? `https://wa.me/${phoneDigits(site.whatsapp)}` : '';
  const igHref = site.instagram || '';

  const showPhone = site.showPhone !== false && phones.length > 0;
  const showWhatsapp = site.showWhatsapp !== false && Boolean(waHref);
  const showEmail = site.showEmail !== false && Boolean(emailHref);
  const showInstagram = site.showInstagram !== false && Boolean(igHref);

  if (!showPhone && !showWhatsapp && !showEmail && !showInstagram) return null;

  if (variant === 'cards') {
    return (
      <div data-site-links className={`flex flex-col gap-3 h-full ${className}`}>
        {showPhone && (
          <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-[#FFFAFC] border border-[#E8C9D5] shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:bg-white">
            <span className="w-11 h-11 rounded-2xl border bg-[#FFF1F5] text-[#493B42] border-[#E8C9D5] flex items-center justify-center shrink-0">
              <Phone className="w-5 h-5" />
            </span>
            <div className="min-w-0 flex-1">
              <b className="block text-sm font-bold text-[#493B42]">{copy.phoneTitle}</b>
              <p className="text-xs text-[#493B42]/70 leading-snug mt-0.5">{copy.phoneDesc}</p>
              <div dir="ltr" className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
                {phones.map((num, idx) => (
                  <a
                    key={`${num}-${idx}`}
                    href={`tel:+${phoneDigits(num)}`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#7B3F55] hover:underline"
                  >
                    <span>{num}</span>
                  </a>
                ))}
              </div>
            </div>
          </div>
        )}

        {showWhatsapp && (
          <a
            href={waHref}
            aria-label={copy.whatsappTitle}
            {...outside}
            className="group flex items-start gap-3.5 p-4 rounded-2xl bg-[#FFFAFC] border border-[#E8C9D5] shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:bg-white"
          >
            <span className="w-11 h-11 rounded-2xl border bg-emerald-50 text-emerald-700 border-emerald-200 flex items-center justify-center shrink-0">
              <WhatsAppIcon className="w-5 h-5" />
            </span>
            <div className="min-w-0 flex-1">
              <b className="block text-sm font-bold text-[#493B42]">{copy.whatsappTitle}</b>
              <p className="text-xs text-[#493B42]/70 leading-snug mt-0.5">{copy.whatsappDesc}</p>
              <span className="inline-flex items-center gap-1 mt-1.5 text-xs font-semibold text-emerald-700 group-hover:underline">
                <span>{copy.whatsappCta}</span>
                <ArrowUpRight className="w-3.5 h-3.5 rtl:-scale-x-100" />
              </span>
            </div>
          </a>
        )}

        {showEmail && (
          <a
            href={emailHref}
            aria-label={copy.emailTitle}
            {...outside}
            className="group flex items-start gap-3.5 p-4 rounded-2xl bg-[#FFFAFC] border border-[#E8C9D5] shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:bg-white"
          >
            <span className="w-11 h-11 rounded-2xl border bg-[#FFF1F5] text-[#8E3B59] border-[#E8C9D5] flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5" />
            </span>
            <div className="min-w-0 flex-1">
              <b className="block text-sm font-bold text-[#493B42]">{copy.emailTitle}</b>
              <p dir="ltr" className="text-xs font-semibold text-[#493B42]/85 break-all mt-0.5">{site.email}</p>
              <span className="inline-flex items-center gap-1 mt-1.5 text-xs font-semibold text-[#7B3F55] group-hover:underline">
                <span>{copy.emailCta}</span>
                <ArrowUpRight className="w-3.5 h-3.5 rtl:-scale-x-100" />
              </span>
            </div>
          </a>
        )}

        {showInstagram && (
          <a
            href={igHref}
            aria-label={copy.instagramTitle}
            {...outside}
            className="group flex items-start gap-3.5 p-4 rounded-2xl bg-[#FFFAFC] border border-[#E8C9D5] shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:bg-white"
          >
            <span className="w-11 h-11 rounded-2xl border bg-[#FFF1F5] text-[#9B3B6B] border-[#E8C9D5] flex items-center justify-center shrink-0">
              <InstagramIcon className="w-5 h-5" />
            </span>
            <div className="min-w-0 flex-1">
              <b className="block text-sm font-bold text-[#493B42]">{copy.instagramTitle}</b>
              <p className="text-xs text-[#493B42]/70 leading-snug mt-0.5">{copy.instagramDesc}</p>
              <span className="inline-flex items-center gap-1 mt-1.5 text-xs font-semibold text-[#7B3F55] group-hover:underline">
                <span>{copy.instagramCta}</span>
                <ArrowUpRight className="w-3.5 h-3.5 rtl:-scale-x-100" />
              </span>
            </div>
          </a>
        )}
      </div>
    );
  }

  const icons = [
    showEmail && {
      key: 'email',
      href: emailHref,
      label: 'Gmail',
      icon: <Mail className="w-4 h-4" />,
      tone: 'text-[#8E3B59] bg-white/90 hover:bg-[#FFF1F5]',
      external: true,
    },
    showPhone && {
      key: 'phone',
      href: phoneHref,
      label: phones.join(', '),
      icon: <Phone className="w-4 h-4" />,
      tone: 'text-[#493B42] bg-white/90 hover:bg-[#FFF1F5]',
      external: false,
    },
    showWhatsapp && {
      key: 'whatsapp',
      href: waHref,
      label: 'WhatsApp',
      icon: <WhatsAppIcon className="w-4 h-4" />,
      tone: 'text-emerald-700 bg-white/90 hover:bg-emerald-50',
      external: true,
    },
    showInstagram && {
      key: 'instagram',
      href: igHref,
      label: 'Instagram',
      icon: <InstagramIcon className="w-4 h-4" />,
      tone: 'text-[#9B3B6B] bg-white/90 hover:bg-[#FFF1F5]',
      external: true,
    },
  ].filter(Boolean);

  if (variant === 'card') {
    return (
      <div data-site-links className={`w-fit max-w-full ${className}`}>
        <div className="inline-flex flex-wrap items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-[#FFF1F5]/85 border border-[#E8C9D5] shadow-2xs">
          {icons.map((b) => (
            <a
              key={b.key}
              href={b.href}
              aria-label={b.label}
              title={b.label}
              {...(b.external ? outside : {})}
              className={`w-10 h-10 rounded-xl border border-[#E8C9D5] inline-flex items-center justify-center shadow-2xs transition-transform duration-150 hover:-translate-y-0.5 ${b.tone}`}
            >
              {b.icon}
            </a>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div data-site-links className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
      {icons.map((b) => (
        <a
          key={b.key}
          href={b.href}
          aria-label={b.label}
          title={b.label}
          {...(b.external ? outside : {})}
          className={`w-8 h-8 rounded-full border border-[#E8C9D5] inline-flex items-center justify-center shadow-2xs transition-transform duration-150 hover:-translate-y-0.5 ${b.tone}`}
        >
          {b.icon}
        </a>
      ))}
    </div>
  );
}

// Matching translucent side-dock on the opposite side of the member dock (for Email, Call, Instagram, WhatsApp)
// Default state: the icons merge into one half-hidden "peek" stack at the
// screen edge. Hovering (desktop) or tapping (touch) springs it open into
// the exact same vertical dock as before - same .side-dock / .water.dock-btn
// styling and effects, untouched.
export function ContactSideDock({ site = {}, hidden = false }) {
  const [open, setOpen] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const wrapRef = useRef(null);
  const close = () => { setOpen(false); setSpinning(false); };
  const start = () => {
    if (open) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setOpen(true);
    else setSpinning(true);
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) close();
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  if (hidden) return null;

  const outside = { target: '_blank', rel: 'noopener noreferrer' };
  const phones = parsePhones(site.phone);
  const emailHref = site.email
    ? `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(site.email)}`
    : '';
  const phoneHref = phones[0] ? `tel:+${phoneDigits(phones[0])}` : '';
  const igHref = site.instagram || '';
  const waHref = site.whatsapp ? `https://wa.me/${phoneDigits(site.whatsapp)}` : '';

  const items = [
    site.dockEmail !== false && emailHref && {
      key: 'email',
      href: emailHref,
      title: `Gmail (${site.email})`,
      icon: <Mail className="w-4 h-4 text-[#8E3B59]" />,
      external: true,
    },
    site.dockPhone !== false && phoneHref && {
      key: 'phone',
      href: phoneHref,
      title: phones.join(', '),
      icon: <Phone className="w-4 h-4 text-[#493B42]" />,
      external: false,
    },
    site.dockInstagram !== false && igHref && {
      key: 'instagram',
      href: igHref,
      title: 'Instagram',
      icon: <InstagramIcon className="w-4 h-4 text-[#9B3B6B]" />,
      external: true,
    },
    site.dockWhatsapp !== false && waHref && {
      key: 'whatsapp',
      href: waHref,
      title: 'WhatsApp',
      icon: <WhatsAppIcon className="w-4 h-4 text-emerald-700" />,
      external: true,
    },
    ...(site.extraLinks || []).map((link, n) => {
      const [Icon, color] = EXTRA_ICONS[link.type] || EXTRA_ICONS.website;
      return { key: `extra-${n}`, href: link.url, title: EXTRA_TYPES[link.type] || 'Website', icon: <Icon className="w-4 h-4" style={{ color }} />, external: true };
    }),
  ].filter(Boolean);

  // Completely remove dock when all contact dock items are hidden
  if (items.length === 0) return null;

  // closed: every current icon merged into one half-hidden circle. Hover or tap: it spins, then opens.
  return (
    <div
      ref={wrapRef}
      data-contact-dock
      className={`merge-dock fixed z-30 max-md:bottom-20 md:top-1/2 ${open ? 'is-open' : ''}`}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') start(); }}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') close(); }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) close(); }}
    >
      {open ? (
        <div className="side-dock flex flex-col gap-2 p-1.5 rounded-full">
          {items.map((item, i) => (
            <a key={item.key} href={item.href} aria-label={item.title} title={item.title} {...(item.external ? outside : {})} className="water dock-btn dock-pop" style={{ animationDelay: `${i * 40}ms` }}>
              {item.icon}
            </a>
          ))}
        </div>
      ) : (
        <button type="button" data-dock-toggle aria-label="Contact us" aria-expanded="false" title="Contact us" onClick={start}
          onAnimationEnd={() => { setSpinning(false); setOpen(true); }}
          className={`side-dock merge-circle ${spinning ? 'is-spinning' : ''}`}>
          {items.map((item, i) => {
            const angle = (i / items.length) * 2 * Math.PI - Math.PI / 2;
            const r = items.length > 1 ? 15 : 0;
            return (
              <span key={item.key} className="merge-icon" style={{ transform: `translate(${Math.cos(angle) * r}px, ${Math.sin(angle) * r}px) scale(.85)` }}>{item.icon}</span>
            );
          })}
        </button>
      )}
    </div>
  );
}

// Translucent pastel glass Scroll Up / Scroll Down button matching Five Star's scroll toggle
export function ScrollArrowButton({ hidden = false }) {
  const [atTop, setAtTop] = useState(true);

  useEffect(() => {
    const update = () => setAtTop(window.scrollY < 150);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  if (hidden) return null;

  return (
    <div className="fixed bottom-16 md:bottom-5 end-3 md:end-4 z-30">
      {atTop ? (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' })}
          aria-label="Go to bottom"
          title="Scroll down"
          className="water w-10 h-10 rounded-full flex items-center justify-center text-[#493B42] bg-white/40 backdrop-blur-md"
        >
          <ArrowDown className="w-4 h-4" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Back to top"
          title="Scroll up"
          className="water w-10 h-10 rounded-full flex items-center justify-center text-[#493B42] bg-white/40 backdrop-blur-md"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
