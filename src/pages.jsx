import React, { useRef, useState } from 'react';
import { CheckCircle2, Mail, MessageCircle, Send, ShieldCheck } from 'lucide-react';
import { getT, LANGUAGES } from './data.js';
import { GlassSelect } from './components.jsx';
import { SiteLinks } from './siteLinks.jsx';
import { getVisibleSiteItems, phoneDigits, SITE_DEFAULTS } from './lib/site.js';
import { PRIVACY_NOTICE } from './privacyText.js';

export const PAGE_KEYS = ['how', 'about', 'privacy', 'terms', 'faq', 'contact'];

// built-in text of each page, in any language
const defaults = (t, key, code) => ({
  how: { title: t.howItWorks, body: [t.howSubtitle, `01. ${t.howStep1Title}\n${t.howStep1Desc}`, `02. ${t.howStep2Title}\n${t.howStep2Desc}`, `03. ${t.howStep3Title}\n${t.howStep3Desc}`, `${t.howTrustTitle}\n${t.howTrustDesc}`].join('\n\n') },
  about: { title: `${t.aboutUs} — ${t.brand}`, body: t.footerTagline },
  privacy: { title: t.privacyPolicy, body: `${t.howTrustTitle}\n${t.howTrustDesc}\n\n${PRIVACY_NOTICE[code] || PRIVACY_NOTICE.en}` },
  terms: { title: t.termsConditions, body: t.termsCheck },
  faq: { title: t.faq, body: `${t.howStep3Title}\n${t.howStep3Desc}` },
  contact: { title: t.contactUs, body: '' },
}[key]);

const CONTACT_COPY = {
  en: {
    eyebrow: "LET'S CONNECT",
    subtitle: "Questions about profiles, verification, or privacy? Reach out anytime — we're here to help.",
    formTitle: 'Send us a message',
    formSub: 'Send via Email or directly on WhatsApp.',
    nameLabel: 'Your Name',
    emailLabel: 'Email Address',
    subjectLabel: 'Subject',
    messageLabel: 'Message',
    sendEmailBtn: 'Send via Email',
    sendWhatsappBtn: 'Send on WhatsApp',
    note: 'Thank you for reaching out to Apna Rishta. We keep your details private and respond promptly.',
    sentBadge: 'Message sent successfully!',
    waOpenedBadge: 'Opening WhatsApp with your message…',
    fillNameMsg: 'Please enter your name and message first.',
  },
  ur: {
    eyebrow: 'رابطے میں رہیں',
    subtitle: 'پروفائل، تصدیق یا رازداری سے متعلق کوئی سوال ہے؟ کسی بھی وقت رابطہ کریں — ہم مدد کے لیے حاضر ہیں۔',
    formTitle: 'ہمیں پیغام بھیجیں',
    formSub: 'ای میل یا براہِ راست واٹس ایپ کے ذریعے پیغام بھیجیں۔',
    nameLabel: 'آپ کا نام',
    emailLabel: 'ای میل ایڈریس',
    subjectLabel: 'موضوع',
    messageLabel: 'پیغام',
    sendEmailBtn: 'ای میل کے ذریعے بھیجیں',
    sendWhatsappBtn: 'واٹس ایپ پر بھیجیں',
    note: 'اپنا رشتہ سے رابطہ کرنے کا شکریہ۔ آپ کی معلومات محفوظ رکھی جاتی ہیں اور جلد جواب دیا جاتا ہے۔',
    sentBadge: 'آپ کا پیغام کامیابی سے بھیج دیا گیا!',
    waOpenedBadge: 'آپ کے پیغام کے ساتھ واٹس ایپ کھل رہا ہے…',
    fillNameMsg: 'براہ کرم پہلے اپنا نام اور پیغام درج کریں۔',
  },
};

const input = 'w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E8C9D5] text-sm text-[#493B42] focus:outline-none focus:ring-2 focus:ring-[#E8C9D5]';

export function InfoPage({ t, lang, view, legalTab, setLegalTab, custom, onStart, notify, site }) {
  const key = view === 'legal' ? legalTab : view;
  const own = custom?.[lang]?.[key];
  const page = own || defaults(t, key, lang);
  const [sending, setSending] = useState(false);
  const [sentBadge, setSentBadge] = useState('');
  const formRef = useRef(null);
  const showMail = site.showMailForm !== false;
  const showWa = site.showWaForm !== false;

  const visibleCount = getVisibleSiteItems(site).length;
  const cCopy = CONTACT_COPY[lang] || CONTACT_COPY.en;
  const waTarget = phoneDigits(site.whatsapp || SITE_DEFAULTS.whatsapp);

  // FormSubmit forwards the email message to the site's inbox without leaving the page
  const send = async (e) => {
    e.preventDefault();
    const form = e.target;
    const data = Object.fromEntries(new FormData(form));
    setSending(true);
    setSentBadge('');
    try {
      const targetEmail = site.email || SITE_DEFAULTS.email;
      const res = await fetch(`https://formsubmit.co/ajax/${targetEmail}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          name: data.name,
          email: data.email,
          subject: data.subject,
          message: data.message,
          _replyto: data.email,
          _subject: `Apna Rishta: ${data.subject}`,
          _template: 'table',
        }),
      });
      const out = await res.json();
      if (!res.ok || String(out.success) !== 'true') throw new Error(out.message);
      notify(t.msgContactSent);
      setSentBadge(cCopy.sentBadge);
      form.reset();
    } catch {
      notify(t.msgNotSent, 'error');
    } finally {
      setSending(false);
    }
  };

  // Direct WhatsApp message sender (like Five Star Fast Food)
  const sendViaWhatsApp = () => {
    const form = formRef.current;
    if (!form || !form.reportValidity()) return;
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    const email = String(fd.get('email') || '').trim();
    const subject = String(fd.get('subject') || '').trim();
    const message = String(fd.get('message') || '').trim();

    if (!name || !email || !message) {
      notify(cCopy.fillNameMsg, 'error');
      return;
    }

    const lines = [
      `Assalam-o-Alaikum Apna Rishta!`,
      `Name: ${name}`,
      email ? `Email: ${email}` : '',
      subject ? `Subject: ${subject}` : '',
      `Message: ${message}`,
    ].filter(Boolean);

    const url = `https://wa.me/${waTarget}?text=${encodeURIComponent(lines.join('\n'))}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    setSentBadge(cCopy.waOpenedBadge);
  };

  const card = 'p-5 sm:p-6 rounded-2xl bg-[#FFFAFC] border border-[#E8C9D5] space-y-3';
  const badge = 'flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700';
  const label = (text, control) => (
    <label className="block space-y-1"><span className="block text-xs font-semibold text-[#493B42]">{text} *</span>{control}</label>
  );
  // the same fields for the e-mail form and the WhatsApp form
  const fields = () => (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {label(cCopy.nameLabel, <input required name="name" placeholder={t.fFirstName} className={input} />)}
        {label(cCopy.emailLabel, <input required type="email" name="email" placeholder="name@example.com" className={input} />)}
      </div>
      {label(cCopy.subjectLabel, <input required name="subject" placeholder={t.subjectPh} className={input} />)}
      {label(cCopy.messageLabel, <textarea required rows={3} name="message" placeholder={t.messagePh} className={input} />)}
    </>
  );

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12">
      <div className="p-6 sm:p-8 rounded-3xl bg-white/95 border border-[#E8C9D5] shadow-sm space-y-6">
        {view === 'legal' && (
          <div className="flex flex-wrap gap-2 border-b border-[#F3E5EB] pb-3">
            {[['privacy', t.privacyPolicy], ['terms', t.termsConditions], ['faq', t.faq]].map(([tab, label]) => (
              <button key={tab} onClick={() => setLegalTab(tab)} className={`px-4 py-1.5 rounded-xl text-xs font-semibold ${legalTab === tab ? 'bg-[#E8C9D5]' : 'bg-[#FFF1F5]'}`}>{label}</button>
            ))}
          </div>
        )}

        {key === 'contact' ? (
          <>
            <div className="space-y-2 border-b border-[#F3E5EB] pb-5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF1F5] border border-[#E8C9D5] text-[11px] font-bold tracking-wide text-[#7B3F55]">
                <Mail className="w-3.5 h-3.5" />
                {cCopy.eyebrow}
              </span>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#493B42]">{page.title}</h1>
              <p className="text-sm text-[#493B42]/75 max-w-2xl">
                {page.body || cCopy.subtitle}
              </p>
            </div>

            <div className="space-y-6">
                  {showMail && (
                    <form data-mail-form onSubmit={send} className={card}>
                      <h2 className="flex items-center gap-2 text-lg font-bold text-[#493B42]"><Mail className="w-5 h-5" />{cCopy.sendEmailBtn}</h2>
                      <input type="text" name="_honey" tabIndex={-1} autoComplete="off" className="hidden" />
                      {fields()}
                      {sentBadge === cCopy.sentBadge && <p className={badge}><CheckCircle2 className="w-4 h-4 shrink-0" />{sentBadge}</p>}
                      <button type="submit" disabled={sending} className="btn-3d w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-white text-sm font-bold disabled:opacity-50">
                        <Send className="w-4 h-4" /><span>{sending ? '…' : cCopy.sendEmailBtn}</span>
                      </button>
                    </form>
                  )}
              <div className={`grid grid-cols-1 gap-6 items-start ${visibleCount > 0 && showWa ? 'md:grid-cols-2' : ''}`}>
                {visibleCount > 0 && <SiteLinks site={site} lang={lang} variant="cards" />}
                  {showWa && (
                    <form data-wa-form ref={formRef} onSubmit={(e) => { e.preventDefault(); sendViaWhatsApp(); }} className={card}>
                      <h2 className="flex items-center gap-2 text-lg font-bold text-emerald-700"><MessageCircle className="w-5 h-5" />{cCopy.sendWhatsappBtn}</h2>
                      {fields()}
                      {sentBadge === cCopy.waOpenedBadge && <p className={badge}><CheckCircle2 className="w-4 h-4 shrink-0" />{sentBadge}</p>}
                      <button type="submit" className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold">
                        <MessageCircle className="w-4 h-4" /><span>{cCopy.sendWhatsappBtn}</span>
                      </button>
                    </form>
                  )}
              </div>
              <small className="block text-[11px] text-[#493B42]/65 leading-relaxed">{cCopy.note}</small>
            </div>
          </>
        ) : (
          <>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#493B42]">{page.title}</h1>
            {key === 'how' && !own ? (
              <>
                <p className="text-sm text-[#493B42]/75">{t.howSubtitle}</p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="p-5 rounded-2xl bg-[#FFF1F5] border border-[#E8C9D5] space-y-2">
                      <span className="font-bold text-base block">0{n}. {t[`howStep${n}Title`]}</span>
                      <p className="leading-relaxed">{t[`howStep${n}Desc`]}</p>
                    </div>
                  ))}
                </div>
                <div className="p-5 rounded-2xl bg-[#FFFAFC] border border-[#E8C9D5] space-y-1">
                  <h3 className="font-bold text-sm flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-emerald-700" />{t.howTrustTitle}</h3>
                  <p className="text-xs">{t.howTrustDesc}</p>
                </div>
              </>
            ) : (
              page.body && <p className="text-sm text-[#493B42]/85 leading-relaxed whitespace-pre-line">{page.body}</p>
            )}
            {key === 'how' && <button onClick={onStart} className="btn-3d px-6 py-2.5 rounded-full text-white text-xs font-bold">{t.createProfile}</button>}
          </>
        )}
      </div>
    </div>
  );
}

const PAGE_NAMES = { how: 'How It Works', about: 'About Us', privacy: 'Privacy Policy', terms: 'Terms & Conditions', faq: 'FAQ', contact: 'Contact Us' };

export function PageEditor({ pages, setPages, notify }) {
  const [code, setCode] = useState('en');
  const [key, setKey] = useState('about');
  const [draft, setDraft] = useState(null);
  const saved = pages?.[code]?.[key];
  const shown = draft || saved || defaults(getT(code), key, code);
  const dir = LANGUAGES.find((l) => l.code === code)?.dir || 'ltr';
  const cls = 'w-full px-3.5 py-2.5 rounded-xl bg-[#FFFAFC] border border-[#E8C9D5] text-sm';
  const store = (value) => {
    setPages((prev) => {
      const forLang = { ...(prev[code] || {}) };
      if (value) forLang[key] = value; else delete forLang[key];
      return { ...prev, [code]: forLang };
    });
    setDraft(null);
  };
  return (
    <div className="p-6 rounded-3xl bg-white border border-[#E8C9D5] space-y-3">
      <h2 className="font-bold text-base">Edit website pages</h2>
      <div className="grid sm:grid-cols-2 gap-3">
        <GlassSelect value={key} onChange={(e) => { setKey(e.target.value); setDraft(null); }} className={cls}>
          {PAGE_KEYS.map((k) => <option key={k} value={k}>{PAGE_NAMES[k]}</option>)}
        </GlassSelect>
        <GlassSelect value={code} onChange={(e) => { setCode(e.target.value); setDraft(null); }} className={cls}>
          {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{`${l.name} — ${l.native}`}</option>)}
        </GlassSelect>
      </div>
      <input dir={dir} aria-label="Page title" value={shown.title} onChange={(e) => setDraft({ ...shown, title: e.target.value })} className={cls} />
      <textarea dir={dir} aria-label="Page text" rows={10} value={shown.body} onChange={(e) => setDraft({ ...shown, body: e.target.value })} className={cls} />
      <div className="flex flex-wrap gap-2">
        <button onClick={() => { store(shown); notify('Page saved.'); }} className="px-5 py-2.5 rounded-xl bg-[#493B42] text-white text-xs font-semibold">Save page</button>
        <button onClick={() => { store(null); notify('Original text restored.'); }} className="px-5 py-2.5 rounded-xl bg-[#FFF1F5] border border-[#E8C9D5] text-xs font-semibold">Restore original</button>
      </div>
    </div>
  );
}
