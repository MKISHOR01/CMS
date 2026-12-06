'use client';
import { useState } from 'react';
import { api, tokens } from '@/lib/api';
import { useMe, useFeature } from '@/lib/auth';

export default function Account() {
  const me = useMe();
  const twoFactorOn = useFeature('twoFactor');
  const [enabled, setEnabled] = useState(me.totpEnabled);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', again: '' });
  const [pwMsg, setPwMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);
  const [off, setOff] = useState({ password: '', code: '' });
  const [tfMsg, setTfMsg] = useState('');

  async function changePw(e: React.FormEvent) {
    e.preventDefault(); setPwMsg(null);
    if (pw.newPassword.length < 8) return setPwMsg({ t: 'Use at least 8 characters', ok: false });
    if (pw.newPassword !== pw.again) return setPwMsg({ t: 'The two new passwords are different', ok: false });
    try {
      const d = await api('/auth/password', { body: { currentPassword: pw.currentPassword, newPassword: pw.newPassword } });
      tokens.set(d.accessToken, d.refreshToken);
      setPw({ currentPassword: '', newPassword: '', again: '' });
      setPwMsg({ t: 'Password changed. Other devices were signed out.', ok: true });
    } catch (e: any) { setPwMsg({ t: e.message, ok: false }); }
  }
  async function start() { setTfMsg(''); try { setSetup(await api('/auth/2fa/setup', { body: {} })); } catch (e: any) { setTfMsg(e.message); } }
  async function enable() {
    setTfMsg('');
    try { const r = await api('/auth/2fa/enable', { body: { code } }); setCodes(r.recoveryCodes); setEnabled(true); setSetup(null); setCode(''); } catch (e: any) { setTfMsg(e.message); }
  }
  async function disable() {
    setTfMsg('');
    try {
      await api('/auth/2fa/disable', { body: off });
      setEnabled(false); setOff({ password: '', code: '' });
      setTfMsg('Two-step login is off. Please sign in again.');
      tokens.clear(); setTimeout(() => (window.location.href = window.location.pathname.replace(/\/account$/, '/login')), 1500);
    } catch (e: any) { setTfMsg(e.message); }
  }

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-semibold">My account</h1>
      <p className="text-sm text-slate-500">{me.name} · {me.email}</p>

      <form onSubmit={changePw} className="card space-y-3">
        <h2 className="font-medium">Change password</h2>
        <div><label className="label">Current password</label><input className="input" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></div>
        <div><label className="label">New password (min 8)</label><input className="input" type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></div>
        <div><label className="label">Repeat new password</label><input className="input" type="password" autoComplete="new-password" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} /></div>
        {pwMsg && <p className={`text-sm ${pwMsg.ok ? 'text-green-600' : 'text-red-600'}`}>{pwMsg.t}</p>}
        <button className="btn">Change password</button>
      </form>

      {(twoFactorOn || enabled) && <div className="card space-y-3">
        <h2 className="font-medium">Two-step sign in {enabled && <span className="ml-2 rounded bg-green-100 px-2 py-0.5 text-xs text-green-800">On</span>}</h2>
        <p className="text-sm text-slate-500">Adds a 6-digit code from an authenticator app (Google Authenticator, Authy, 1Password) to every sign in.</p>
        {codes && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm dark:bg-slate-700">
            <b>Save these recovery codes now.</b> Each works once if you lose your phone. They will not be shown again.
            <pre className="mt-2 font-mono">{codes.join('\n')}</pre>
            <button className="btn-ghost mt-2" onClick={() => setCodes(null)}>I saved them</button>
          </div>
        )}
        {!twoFactorOn && <p className="text-sm text-amber-700">Setting up two-step sign in is switched off for now. Yours stays active.</p>}
        {!enabled && !setup && <button className="btn" onClick={start}>Set up two-step sign in</button>}
        {setup && (
          <div className="space-y-3">
            <p className="text-sm">1. Scan this with your authenticator app (or enter the key by hand).</p>
            <img src={setup.qr} alt="QR code" className="h-44 w-44 rounded bg-white p-2" />
            <p className="break-all font-mono text-xs">{setup.secret}</p>
            <div><label className="label">2. Enter the 6-digit code it shows</label><input className="input !w-40 tracking-widest" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} /></div>
            <button className="btn" onClick={enable}>Turn on</button>
          </div>
        )}
        {enabled && !codes && (
          <div className="space-y-2">
            <p className="text-sm">To turn it off, confirm your password and a current code.</p>
            <input className="input" type="password" placeholder="Password" value={off.password} onChange={(e) => setOff({ ...off, password: e.target.value })} />
            <input className="input" inputMode="numeric" placeholder="6-digit code" value={off.code} onChange={(e) => setOff({ ...off, code: e.target.value })} />
            <button className="btn-danger" onClick={disable}>Turn off</button>
          </div>
        )}
        {tfMsg && <p className="text-sm text-red-600">{tfMsg}</p>}
      </div>}
    </div>
  );
}
