'use client';
import { useEffect, useState } from 'react';
import { DEFAULT_LAYOUT, FieldDef, LayoutSettings } from '@cms/shared';
import { api } from '@/lib/api';
import { Form } from '@/components/FieldEditor';

const actionTypes = ['none', 'navigate', 'link'];
const linkFields: FieldDef[] = [
  { name: 'label', label: 'Label', type: 'text' },
  { name: 'actionType', label: 'Type', type: 'select', options: actionTypes },
  { name: 'actionValue', label: 'Screen or URL', type: 'text', typeField: 'actionType' },
];

const HEADER: FieldDef[] = [
  { name: 'enabled', label: 'Show header', type: 'boolean' },
  { name: 'logo', label: 'Logo', type: 'image' },
  { name: 'logoHeight', label: 'Logo height (px)', type: 'number' },
  { name: 'showSiteName', label: 'Show site name next to logo', type: 'boolean' },
  { name: 'height', label: 'Min header height (px)', type: 'number' },
  { name: 'layout', label: 'Layout', type: 'select', options: ['space-between', 'center', 'left'] },
  { name: 'sticky', label: 'Sticky (stays on top while scrolling)', type: 'boolean' },
  { name: 'border', label: 'Bottom border', type: 'boolean' },
  { name: 'backgroundColor', label: 'Background color (empty = theme surface)', type: 'color' },
  { name: 'textColor', label: 'Text color (empty = theme text)', type: 'color' },
  { name: 'menuSource', label: 'Menu', type: 'select', options: ['auto', 'custom'], help: 'auto = screens marked "show in navigation"; custom = links below' },
  { name: 'links', label: 'Custom menu links', type: 'list', itemFields: linkFields },
  { name: 'ctaLabel', label: 'Button label (empty = no button)', type: 'text' },
  { name: 'ctaActionType', label: 'Button type', type: 'select', options: actionTypes },
  { name: 'ctaActionValue', label: 'Button screen or URL', type: 'text', typeField: 'ctaActionType' },
];
const FOOTER: FieldDef[] = [
  { name: 'enabled', label: 'Show footer', type: 'boolean' },
  { name: 'text', label: 'About text', type: 'textarea' },
  { name: 'columns', label: 'Link columns', type: 'list', itemFields: [
    { name: 'title', label: 'Column title', type: 'text' },
    { name: 'links', label: 'Links', type: 'list', itemFields: linkFields },
  ] },
  { name: 'social', label: 'Social / bottom links', type: 'list', itemFields: linkFields },
  { name: 'copyright', label: 'Copyright', type: 'text', help: '{year} and {siteName} are replaced' },
  { name: 'align', label: 'Align', type: 'select', options: ['left', 'center'] },
  { name: 'backgroundColor', label: 'Background color (empty = theme surface)', type: 'color' },
  { name: 'textColor', label: 'Text color (empty = muted text)', type: 'color' },
];

export default function LayoutPage() {
  const [l, setL] = useState<LayoutSettings>(DEFAULT_LAYOUT);
  const [msg, setMsg] = useState('');
  useEffect(() => { api('/settings/layout').then(setL); }, []);
  async function save() {
    try { await api('/settings/layout', { method: 'PUT', body: l }); setMsg('Saved. The website updates within ~15 seconds.'); } catch (e: any) { setMsg(e.message); }
  }
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Header & footer</h1>
        <div className="flex items-center gap-3"><span className="text-sm text-green-600">{msg}</span><button className="btn" onClick={save}>Save</button></div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card space-y-3"><h2 className="font-medium">Header</h2>
          <Form fields={HEADER} values={l.header as any} onChange={(v) => setL({ ...l, header: v as any })} /></div>
        <div className="card space-y-3"><h2 className="font-medium">Footer</h2>
          <Form fields={FOOTER} values={l.footer as any} onChange={(v) => setL({ ...l, footer: v as any })} /></div>
      </div>
    </div>
  );
}
