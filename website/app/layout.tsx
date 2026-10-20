import type { Metadata, Viewport } from 'next';
import { Nunito_Sans } from 'next/font/google';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';

import { Providers } from '@/components/providers/Providers';
import { site } from '@/content';
import { tokensCss } from '@/lib/tokens-css';

import './globals.css';

const nunito = Nunito_Sans({ subsets: ['latin'], variable: '--font-nunito', display: 'swap' });

// Material Symbols Outlined, cut down to the icons the site uses. Rebuild with `npm run icons`.
const symbols = localFont({
  src: './fonts/material-symbols-outlined.woff2',
  variable: '--font-symbols',
  display: 'block',
  weight: '500',
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: 'BoshPlus: study smarter, pass your exams', template: '%s · BoshPlus' },
  description: site.description,
  applicationName: site.name,
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    siteName: site.name,
    title: 'BoshPlus: study smarter, pass your exams',
    description: site.description,
    url: '/',
    locale: 'en',
  },
  twitter: { card: 'summary_large_image', title: 'BoshPlus: study smarter, pass your exams', description: site.description },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F5F6FB' },
    { media: '(prefers-color-scheme: dark)', color: '#12121F' },
  ],
};

// Applies a saved light/dark choice before the first paint, so there is no flash of the wrong theme.
const themeScript = `(function(){try{var t=localStorage.getItem('bp-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t;}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${nunito.variable} ${symbols.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <style dangerouslySetInnerHTML={{ __html: tokensCss }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
