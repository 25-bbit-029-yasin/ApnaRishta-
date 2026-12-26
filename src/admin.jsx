import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { adminLogin, adminResetWithRecoveryCode, adminUpdateCredentials } from './lib/adminApi.js';

const field = 'w-full px-3.5 py-2.5 rounded-xl bg-[#FFFAFC] border border-[#E8C9D5] text-sm';
const primary = 'w-full py-3 rounded-xl bg-[#493B42] hover:bg-[#6F4757] text-white font-semibold text-sm';

function Field({ label, ...props }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold mb-1">{label}</span>
      <input dir="ltr" required className={field} {...props} />
    </label>
  );
}

// onUnlock receives the signed admin session token - App.jsx keeps it in
// state and sends it along with every approve/block/delete request so the
// serverless function (api/admin-profiles.js) can verify the request really
// came from a logged-in admin.
export function AdminLogin({ onUnlock, notify }) {
  const [forgot, setForgot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ u: '', p: '', r: '', n: '', c: '' });
  const bind = (k) => ({ value: f[k], onChange: (e) => setF({ ...f, [k]: e.target.value }) });

  const login = async (e) => {
    e.preventDefault();
    setBusy(true);
    const result = await adminLogin(f.u.trim(), f.p);
    setBusy(false);
    if (result.token) onUnlock(result.token, f.u.trim());
    else notify(result.error || 'Wrong username or password.', 'error');
  };

  const reset = async (e) => {
    e.preventDefault();
    if (f.n.length < 8) return notify('New password must be at least 8 characters.', 'error');
    if (f.n !== f.c) return notify('Passwords do not match.', 'error');
    setBusy(true);
    const result = await adminResetWithRecoveryCode(f.u.trim(), f.r.trim().toUpperCase(), f.n);
    setBusy(false);
    if (result.error) return notify(result.error, 'error');
    setForgot(false);
    setF({ u: f.u, p: '', r: '', n: '', c: '' });
    notify('Password changed. Log in with the new password.');
  };

  return (
    <div dir="ltr" className="max-w-md mx-auto my-8 p-8 rounded-3xl bg-white/90 border-2 border-[#E8C9D5] shadow-2xl space-y-5">
      <div className="text-center space-y-2">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-[#493B42] text-white flex items-center justify-center"><ShieldCheck className="w-6 h-6" /></div>
        <h1 className="text-xl font-bold text-[#493B42]">Admin Panel — Apna Rishta</h1>
      </div>
      <form onSubmit={forgot ? reset : login} className="space-y-4">
        <Field label="Username" autoComplete="username" {...bind('u')} />
        {forgot ? (
          <>
            <Field label="Recovery code" {...bind('r')} />
            <Field label="New password" type="password" {...bind('n')} />
            <Field label="Confirm new password" type="password" {...bind('c')} />
          </>
        ) : (
          <Field label="Password" type="password" autoComplete="current-password" {...bind('p')} />
        )}
        <button type="submit" disabled={busy} className={primary + ' disabled:opacity-60'}>
          {busy ? 'Please wait…' : forgot ? 'Reset password' : 'Log in'}
        </button>
        <button type="button" onClick={() => setForgot(!forgot)} className="w-full text-xs font-bold text-[#8C5869] underline">
          {forgot ? 'Back to login' : 'Forgot password?'}
        </button>
      </form>
    </div>
  );
}

export function AdminCredentials({ notify }) {
  const [f, setF] = useState({ cur: '', u: '', n: '' });
  const [busy, setBusy] = useState(false);
  const bind = (k) => ({ value: f[k], onChange: (e) => setF({ ...f, [k]: e.target.value }) });
  const submit = async (e) => {
    e.preventDefault();
    if (!f.u.trim()) return notify('Username is required.', 'error');
    if (f.n && f.n.length < 8) return notify('New password must be at least 8 characters.', 'error');
    setBusy(true);
    const result = await adminUpdateCredentials(f.cur, f.u.trim(), f.n);
    setBusy(false);
    if (result.error) return notify(result.error, 'error');
    setF({ cur: '', u: result.u, n: '' });
    notify('Login details updated.');
  };
  return (
    <form onSubmit={submit} dir="ltr" className="p-6 rounded-3xl bg-white border border-[#E8C9D5] space-y-3">
      <h3 className="font-bold text-sm">Update username & password</h3>
      <Field label="Current password" type="password" {...bind('cur')} />
      <Field label="Username" {...bind('u')} />
      <Field label="New password (leave empty to keep)" type="password" required={false} {...bind('n')} />
      <button type="submit" disabled={busy} className={primary + ' disabled:opacity-60'}>{busy ? 'Please wait…' : 'Update'}</button>
    </form>
  );
}
