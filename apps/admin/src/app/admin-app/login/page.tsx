'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { API, api, tokens } from '@/lib/api';
import { adminHref } from '@/lib/paths';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [challenge, setChallenge] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const [canReset, setCanReset] = useState(false);
  useEffect(() => { fetch(`${API}/public/config`).then((r) => r.json()).then((c) => setCanReset(!!c.features?.passwordReset)).catch(() => undefined); }, []);

  const done = (d: any) => { tokens.set(d.accessToken, d.refreshToken); router.replace(adminHref()); };

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      if (challenge) { done(await api('/auth/login/2fa', { body: { challengeToken: challenge, code } })); return; }
      const d = await api('/auth/login', { body: { email, password } });
      if (d.twoFactorRequired) { setChallenge(d.challengeToken); setCode(''); } else done(d);
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  }
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4">
        <h1 className="text-xl font-semibold">CMS Admin</h1>
        {!challenge ? (
          <>
            <div><label className="label">Email</label><input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div><label className="label">Password</label><input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
          </>
        ) : (
          <div>
            <label className="label">Code from your authenticator app</label>
            <input className="input tracking-widest" inputMode="numeric" autoComplete="one-time-code" autoFocus value={code} onChange={(e) => setCode(e.target.value)} />
            <p className="mt-1 text-xs text-slate-500">Lost your phone? Enter one of your recovery codes instead.</p>
          </div>
        )}
        {err && <p className="text-sm text-red-600">{err}</p>}
        <button className="btn w-full" disabled={busy}>{challenge ? 'Verify' : 'Sign in'}</button>
        {!challenge ? (canReset ? <Link href={adminHref('/forgot')} className="block text-center text-sm text-slate-500 hover:underline">Forgot your password?</Link> : null)
          : <button type="button" className="block w-full text-center text-sm text-slate-500 hover:underline" onClick={() => { setChallenge(''); setErr(''); }}>Back</button>}
      </form>
    </main>
  );
}
