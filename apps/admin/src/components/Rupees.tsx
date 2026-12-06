'use client';
import { useEffect, useState } from 'react';

/** Money field: people type rupees ("249.50"), the app stores whole paise (24950). */
export default function Rupees({ value, onChange, placeholder, className = 'input' }: { value: number | null | undefined; onChange: (paise: number) => void; placeholder?: string; className?: string }) {
  const show = (p: number | null | undefined) => (p === null || p === undefined ? '' : String(p / 100));
  const [text, setText] = useState(show(value));
  // follow the outside value when it changes by itself (switching to another dish)
  useEffect(() => { if (Math.round((parseFloat(text) || 0) * 100) !== (value ?? 0)) setText(show(value)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [value]);
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">₹</span>
      <input
        className={`${className} !pl-7`} inputMode="decimal" placeholder={placeholder} value={text}
        onChange={(e) => {
          const t = e.target.value.replace(/[^\d.]/g, '').replace(/^(\d*\.\d{0,2}).*$/, '$1');
          setText(t); onChange(Math.round((parseFloat(t) || 0) * 100));
        }}
      />
    </div>
  );
}
