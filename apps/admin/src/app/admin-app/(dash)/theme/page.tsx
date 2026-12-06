'use client';
import { useEffect, useState } from 'react';
import { DEFAULT_THEME, FieldDef, Theme } from '@cms/shared';
import { api } from '@/lib/api';
import { Form } from '@/components/FieldEditor';

const FIELDS: FieldDef[] = [
  { name: 'primary', label: 'Primary', type: 'color' },
  { name: 'secondary', label: 'Secondary', type: 'color' },
  { name: 'background', label: 'App background', type: 'color' },
  { name: 'surface', label: 'Card surface', type: 'color' },
  { name: 'text', label: 'Text', type: 'color' },
  { name: 'mutedText', label: 'Muted text', type: 'color' },
  { name: 'danger', label: 'Danger', type: 'color' },
  { name: 'radius', label: 'Corner radius', type: 'number' },
  { name: 'spacing', label: 'Spacing', type: 'number' },
  { name: 'fontFamily', label: 'Font family', type: 'text', help: '"System" uses the device default' },
];

export default function ThemePage() {
  const [theme, setTheme] = useState<Theme>(DEFAULT_THEME);
  const [msg, setMsg] = useState('');
  useEffect(() => { api('/settings/theme').then(setTheme); }, []);
  async function save() { await api('/settings/theme', { method: 'PUT', body: theme }); setMsg('Saved. Apps pick it up on next config fetch.'); }
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Theme & colors</h1>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card space-y-3">
          <Form fields={FIELDS} values={theme as any} onChange={(v) => setTheme(v as Theme)} />
          <div className="flex items-center gap-3">
            <button className="btn" onClick={save}>Save theme</button>
            <button className="btn-ghost" onClick={() => setTheme(DEFAULT_THEME)}>Reset defaults</button>
            <span className="text-sm text-green-600">{msg}</span>
          </div>
        </div>
        <div className="card" style={{ background: theme.background }}>
          <div style={{ background: theme.surface, borderRadius: theme.radius, padding: theme.spacing, color: theme.text, fontFamily: theme.fontFamily === 'System' ? undefined : theme.fontFamily }}>
            <b>Preview card</b>
            <p style={{ color: theme.mutedText }}>Muted text sample</p>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <span style={{ background: theme.primary, color: '#fff', padding: '6px 12px', borderRadius: theme.radius }}>Primary</span>
              <span style={{ background: theme.secondary, color: '#fff', padding: '6px 12px', borderRadius: theme.radius }}>Secondary</span>
              <span style={{ background: theme.danger, color: '#fff', padding: '6px 12px', borderRadius: theme.radius }}>Danger</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
