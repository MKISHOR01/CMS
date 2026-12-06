'use client';
import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { adminHref } from '@/lib/paths';

function ResetForm() {
  const token = useSearchParams().get('token') ?? '';
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    if (password.length < 8) { setErr('Use at least 8 characters'); return; }
    if (password !== again) { setErr('The two passwords are different'); return; }
    try { await api('/auth/reset', { body: { token, password } }); setDone(true); } catch (e: any) { setErr(e.message); }
  }
  return (
    <form onSubmit={submit} className="card w-full max-w-sm space-y-4">
      <h1 className="text-xl font-semibold">Choose a new password</h1>
      {done ? <p className="text-sm text-green-600">Password changed. You were signed out everywhere.</p> : (
        <>
          <div><label className="label">New password</label><input className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
          <div><label className="label">Repeat it</label><input className="input" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} /></div>
          {err && <p className="text-sm text-red-600">{err}</p>}
          <button className="btn w-full" disabled={!token}>Change password</button>
        </>
      )}
      <Link href={adminHref('/login')} className="block text-center text-sm text-slate-500 hover:underline">{done ? 'Sign in' : 'Back to sign in'}</Link>
    </form>
  );
}
export default function Reset() {
  return <main className="flex min-h-screen items-center justify-center p-4"><Suspense><ResetForm /></Suspense></main>;
}
