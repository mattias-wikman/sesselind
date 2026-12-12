import './globals.css';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Header } from '@/components/Header';
import { site } from '@/lib/content';

// Aktiv Grotesk is licensed through Adobe Fonts. Set NEXT_PUBLIC_ADOBE_FONTS_KIT to the
// id of a web project that includes Aktiv Grotesk (400 and 700) to load it.
const kit = process.env.NEXT_PUBLIC_ADOBE_FONTS_KIT;

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: site.title,
  openGraph: { siteName: site.title, type: 'website' },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-US">
      <head>{kit ? <link rel="stylesheet" href={`https://use.typekit.net/${kit}.css`} /> : null}</head>
      <body>
        <Header />
        <main id="page">{children}</main>
      </body>
    </html>
  );
}
