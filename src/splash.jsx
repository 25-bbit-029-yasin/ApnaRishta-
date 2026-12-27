import React, { useEffect, useRef } from 'react';

const WELCOME = { en: 'Welcome to', ur: 'خوش آمدید', hi: 'स्वागत है', pa: 'جی آیاں نوں', ps: 'ښه راغلاست', ar: 'أهلاً بكم في', fa: 'خوش آمدید به', bn: 'স্বাগতম', es: 'Bienvenido a', pt: 'Bem-vindo ao', fr: 'Bienvenue sur', de: 'Willkommen bei', it: 'Benvenuto su', nl: 'Welkom bij', tr: 'Hoş geldiniz', ru: 'Добро пожаловать', zh: '欢迎来到', ja: 'ようこそ', ko: '환영합니다', vi: 'Chào mừng đến với', th: 'ยินดีต้อนรับสู่', id: 'Selamat datang di', ms: 'Selamat datang ke', sw: 'Karibu' };

// full-screen greeting: the logo on first opening, the member's photo after login. Tap to skip.
export function Splash({ lang, brand, photo, name, duration = 4500, onDone }) {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const timer = setTimeout(() => done.current(), duration);
    return () => clearTimeout(timer);
  }, [duration]);
  return (
    <div data-splash role="status" onClick={() => done.current()} className="splash" style={{ '--life': `${duration}ms` }}>
      {['8%', '26%', '48%', '70%', '88%'].map((left, i) => <span key={left} aria-hidden="true" className="splash-heart" style={{ left, animationDelay: `${i * 0.5}s` }}>♥</span>)}
      <div className="splash-ring">
        <img src={photo || `${import.meta.env.BASE_URL}logo.svg`} alt="" className={photo ? 'splash-photo' : 'splash-logo'} onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = `${import.meta.env.BASE_URL}logo.svg`; }} />
      </div>
      <p className="splash-welcome">{WELCOME[lang] || WELCOME.en}</p>
      <h1 className="splash-brand brand-shine">{brand}</h1>
      {name && <p className="splash-name">{name}</p>}
      <span aria-hidden="true" className="splash-bar" />
    </div>
  );
}
