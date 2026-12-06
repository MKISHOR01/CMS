import './globals.css';
import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = { title: 'CMS Admin' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* lets the CSS hide sections until they scroll into view, but only in browsers that will run the script that reveals them */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
