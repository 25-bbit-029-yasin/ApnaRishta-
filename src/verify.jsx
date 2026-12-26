import React, { useState } from 'react';
import { MailCheck } from 'lucide-react';

// The e-mailed code: used after registering and for a forgotten password
export function CodeEntry({ t, email, testCode, onVerify, onResend, onBack, askPassword = false }) {
  const [code, setCode] = useState('');
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const field = 'w-full px-3.5 py-2.5 rounded-xl bg-[#FFFAFC] border border-[#E8C9D5] text-sm';

  const run = async (job) => { setBusy(true); try { await job(); } finally { setBusy(false); } };
  const submit = (e) => {
    e.preventDefault();
    run(() => onVerify(code, pass, again));
  };

  return (
    <form data-verify onSubmit={submit} className="max-w-md mx-auto space-y-4 text-center">
      <MailCheck className="w-12 h-12 mx-auto text-[#8C5869]" />
      <h2 className="text-xl font-bold text-[#493B42]">{t.verifyTitle}</h2>
      <p className="text-xs text-[#493B42]/75">{t.verifyDesc} <b dir="ltr">{email}</b></p>
      {testCode && (
        <p dir="ltr" data-test-code={testCode} className="text-xs p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
          Local test mode (no e-mail is sent). Your code: <b className="text-base tracking-widest">{testCode}</b>
        </p>
      )}
      <input dir="ltr" required inputMode="numeric" autoComplete="one-time-code" maxLength={10} aria-label={t.codeLabel} placeholder={t.codeLabel}
        value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className={`${field} text-center text-lg tracking-[0.35em]`} />
      {askPassword && (
        <>
          <input type="password" dir="ltr" required aria-label={t.newPasswordLabel} placeholder={t.newPasswordLabel} value={pass} onChange={(e) => setPass(e.target.value)} className={field} />
          <input type="password" dir="ltr" required aria-label={t.confirmNewPasswordLabel} placeholder={t.confirmNewPasswordLabel} value={again} onChange={(e) => setAgain(e.target.value)} className={field} />
        </>
      )}
      <button type="submit" disabled={busy} className="w-full py-3 rounded-xl bg-[#E8C9D5] hover:bg-[#dfb3c4] text-[#493B42] font-bold text-sm disabled:opacity-60">
        {busy ? t.pleaseWait : askPassword ? t.resetPasswordBtn : t.verifyBtn}
      </button>
      <button type="button" disabled={busy} onClick={() => run(onResend)} className="block mx-auto text-xs font-bold text-[#8C5869] underline">{t.resendBtn}</button>
      {onBack && <button type="button" onClick={onBack} className="block mx-auto text-xs text-[#493B42]/70 underline">{t.backToLoginBtn}</button>}
    </form>
  );
}
