'use client';
import { useCallback, useEffect, useState } from 'react';
import { SiteSettings } from '@cms/shared';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { fmt } from '@/lib/dates';

/**
 * Publish / request publish, and a private preview link.
 * `prepare` saves pending edits first and returns false if saving failed.
 */
export default function PublishBar({ screenId, prepare, onPublished, publishLabel = 'Publish' }: {
  screenId: string; prepare: () => Promise<boolean>; onPublished: () => void; publishLabel?: string;
}) {
  const me = useMe();
  const [site, setSite] = useState<SiteSettings | null>(null);
  const [reqs, setReqs] = useState<any[]>([]);
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadReqs = useCallback(() => api(`/screens/${screenId}/publish-requests`).then(setReqs).catch(() => setReqs([])), [screenId]);
  useEffect(() => { api('/settings/site').then(setSite); loadReqs(); }, [loadReqs]);

  const isApprover = me.role === 'super_admin' || me.permissions.includes('approvals');
  const needsApproval = !!site?.requireApproval && !isApprover;
  const pending = reqs.find((r) => r.status === 'pending');
  const latest = reqs[0];
  const say = (t: string, ok = true) => { setMsg({ t, ok }); setTimeout(() => setMsg(null), 6000); };

  async function go() {
    setBusy(true);
    try {
      if (!(await prepare())) return;
      if (needsApproval) {
        const note = prompt('Add a note for the reviewer (optional)');
        if (note === null) return;
        await api(`/screens/${screenId}/publish-request`, { body: { note } });
        say('Sent for review. You will get an email when it is decided.'); loadReqs();
      } else {
        const r = await api(`/screens/${screenId}/publish`, { body: {} });
        say(`Published. Your changes are live (version ${r.version}).`); onPublished();
      }
    } catch (e: any) { say(e.message, false); } finally { setBusy(false); }
  }
  async function makeLink() {
    setBusy(true);
    try { if (await prepare()) setLink(await api(`/screens/${screenId}/preview-link`, { body: { hours: 48 } })); } catch (e: any) { say(e.message, false); } finally { setBusy(false); }
  }
  async function revoke() { await api(`/screens/${screenId}/preview-links`, { method: 'DELETE' }); setLink(null); say('All preview links for this page were turned off.'); }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {msg && <span className={`max-w-sm text-sm ${msg.ok ? 'text-green-600' : 'text-red-600'}`}>{msg.t}</span>}
        <button className="btn-ghost" disabled={busy} onClick={makeLink}>Preview link</button>
        <button className="btn" disabled={busy || (needsApproval && !!pending)} onClick={go}>
          {needsApproval ? (pending ? 'Waiting for review' : 'Save & request publish') : `Save & ${publishLabel.toLowerCase()}`}
        </button>
      </div>
      {needsApproval && latest && (
        <p className="text-right text-xs text-slate-500">
          Last request: <b>{latest.status}</b>{latest.reviewedBy ? ` by ${latest.reviewedBy}` : ''}{latest.reviewNote ? ` ("${latest.reviewNote}")` : ''} · {fmt(latest.createdAt)}
        </p>
      )}
      {link && (
        <div className="rounded-lg border border-slate-200 p-2 text-sm dark:border-slate-700">
          <div className="mb-1 text-xs text-slate-500">Anyone with this link can see the saved draft until {fmt(link.expiresAt)}. It never shows on the public site.</div>
          <div className="flex gap-2">
            <input readOnly className="input font-mono text-xs" value={link.url} onFocus={(e) => e.currentTarget.select()} />
            <button className="btn-ghost" onClick={() => navigator.clipboard?.writeText(link.url).then(() => say('Link copied'))}>Copy</button>
            <a className="btn-ghost" href={link.url} target="_blank" rel="noopener noreferrer">Open</a>
            <button className="btn-danger" onClick={revoke}>Turn off</button>
          </div>
        </div>
      )}
    </div>
  );
}
