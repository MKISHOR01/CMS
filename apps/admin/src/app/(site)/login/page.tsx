'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { accountApi } from '@/lib/account-api';
import { useAccount } from '@/components/account/AccountProvider';

function LoginForm() {
  const { theme, signIn, customer } = useAccount();
  const router = useRouter();
  const next = useSearchParams().get('next');
  const target = next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const codeBox = useRef<HTMLInputElement>(null);

  useEffect(() => { if (customer) router.replace(target); }, [customer, router, target]);
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);
  useEffect(() => { if (step === 'code') codeBox.current?.focus(); }, [step]);

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault(); setErr(''); setBusy(true);
    try { const r = await accountApi('/auth/otp', { body: { phone } }); setStep('code'); setWait(r.resendInSeconds ?? 30); }
    catch (e: any) { setErr(e.message); }
    setBusy(false);
  }
  async function verify(e: React.FormEvent) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { const r = await accountApi('/auth/verify', { body: { phone, code, name: name || undefined } }); signIn(r.token, r.customer); router.replace(target); }
    catch (e: any) { setErr(e.message); setBusy(false); }
  }
  const input = { width: '100%', padding: '12px 14px', borderRadius: theme.radius, border: '1px solid #0003', background: theme.surface, color: theme.text, fontSize: 16 } as const;
  const button = { width: '100%', padding: '12px', borderRadius: theme.radius, border: 0, background: theme.primary, color: '#fff', fontWeight: 700, fontSize: 16, cursor: 'pointer', opacity: busy ? 0.6 : 1 } as const;

  return (
    <div style={{ maxWidth: 400, margin: '32px auto', background: theme.surface, padding: 24, borderRadius: theme.radius, border: '1px solid #0001' }}>
      <h1 style={{ fontSize: 24, fontWeight: 800, margin: 0 }}>{step === 'phone' ? 'Sign in or sign up' : 'Enter the code'}</h1>
      <p style={{ color: theme.mutedText, fontSize: 14 }}>{step === 'phone' ? 'We will text you a 6 digit code. No password needed.' : `We sent a code to +91 ${phone}.`}</p>
      {step === 'phone' ? (
        <form onSubmit={sendCode} style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', gap: 8 }}><span style={{ ...input, width: 64, textAlign: 'center' }}>+91</span><input style={input} inputMode="numeric" autoComplete="tel-national" placeholder="10 digit mobile number" value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d ]/g, '').slice(0, 11))} autoFocus /></div>
          {err && <p role="alert" style={{ color: '#dc2626', margin: 0, fontSize: 14 }}>{err}</p>}
          <button style={button} disabled={busy || phone.replace(/\D/g, '').length < 10}>Send code</button>
        </form>
      ) : (
        <form onSubmit={verify} style={{ display: 'grid', gap: 12 }}>
          <input ref={codeBox} style={{ ...input, letterSpacing: 8, textAlign: 'center', fontSize: 22 }} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="••••••" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          <input style={input} placeholder="Your name (first time only)" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
          {err && <p role="alert" style={{ color: '#dc2626', margin: 0, fontSize: 14 }}>{err}</p>}
          <button style={button} disabled={busy || code.length !== 6}>Continue</button>
          <button type="button" disabled={wait > 0 || busy} onClick={() => sendCode()} style={{ background: 'none', border: 0, color: wait > 0 ? theme.mutedText : theme.primary, cursor: wait > 0 ? 'default' : 'pointer', fontSize: 14 }}>{wait > 0 ? `Send again in ${wait}s` : 'Send the code again'}</button>
          <button type="button" onClick={() => { setStep('phone'); setCode(''); setErr(''); }} style={{ background: 'none', border: 0, color: theme.mutedText, fontSize: 14, cursor: 'pointer' }}>Use a different number</button>
        </form>
      )}
    </div>
  );
}
export default function Login() { return <Suspense><LoginForm /></Suspense>; }
