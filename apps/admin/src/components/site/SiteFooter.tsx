import { FooterSettings, LinkItem, SiteSettings, Theme } from '@cms/shared';
import { resolveHref } from '@/lib/links';

export default function SiteFooter({ footer, site, theme, wrap }: { footer: FooterSettings; site: SiteSettings; theme: Theme; wrap: React.CSSProperties }) {
  const bg = footer.backgroundColor || theme.surface;
  const fg = footer.textColor || theme.mutedText;
  const copy = footer.copyright.replace('{year}', String(new Date().getFullYear())).replace('{siteName}', site.siteName);
  const a = (l: LinkItem) => resolveHref(l.actionType, l.actionValue, site.homeScreenKey);
  const center = footer.align === 'center';
  return (
    <footer style={{ background: bg, color: fg, borderTop: '1px solid #0001', marginTop: 24 }}>
      <div className="mx-auto py-8 text-sm" style={{ ...wrap, textAlign: center ? 'center' : 'left' }}>
        {(footer.text || footer.columns.length > 0) && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 32, justifyContent: center ? 'center' : 'space-between', marginBottom: 24 }}>
            {footer.text && <p style={{ maxWidth: 360, whiteSpace: 'pre-wrap', margin: 0 }}>{footer.text}</p>}
            {footer.columns.map((c, i) => (
              <div key={i}>
                <div style={{ fontWeight: 700, marginBottom: 8, color: footer.textColor || theme.text }}>{c.title}</div>
                <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }}>
                  {c.links.filter((l) => a(l)).map((l, k) => <li key={k}><a href={a(l)!} style={{ color: 'inherit', textDecoration: 'none' }}>{l.label}</a></li>)}
                </ul>
              </div>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, justifyContent: center ? 'center' : 'space-between', alignItems: 'center' }}>
          <span>{copy}</span>
          <span style={{ display: 'flex', gap: 14 }}>
            {footer.social.filter((l) => a(l)).map((l, i) => <a key={i} href={a(l)!} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit' }}>{l.label}</a>)}
          </span>
        </div>
      </div>
    </footer>
  );
}
