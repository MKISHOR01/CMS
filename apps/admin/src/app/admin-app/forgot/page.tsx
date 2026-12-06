'use client';
import Link from 'next/link';
import { useState } from 'react';
import { api } from '@/lib/api';
import { adminHref } from '@/lib/paths';

export default function Forgot() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    try { await api('/auth/forgot', { body: { email } }); setSent(true); } catch (e: any) { setErr(e.message); }
  }
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4">
        <h1 className="text-xl font-semibold">Reset your password</h1>
        {sent ? <p className="text-sm">If an account exists for <b>{email}</b>, we have sent a link to reset the password. It works for 1 hour.</p> : (
          <>
            <div><label className="label">Your email</label><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            {err && <p className="text-sm text-red-600">{err}</p>}
            <button className="btn w-full">Send reset link</button>
          </>
        )}
        <Link href={adminHref('/login')} className="block text-center text-sm text-slate-500 hover:underline">Back to sign in</Link>
      </form>
    </main>
  );
}
