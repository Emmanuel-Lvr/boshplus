import type { Metadata, Viewport } from 'next';
import { Nunito_Sans } from 'next/font/google';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';

import { LangProvider } from '@/components/providers/LangProvider';
import { Providers } from '@/components/providers/Providers';
import { pickClientDict } from '@/content';
import { currentLang, dict } from '@/lib/dict';
import { HTML_LANG, LANGS, localize } from '@/lib/i18n';
import { alternatesFor } from '@/lib/seo';
import { tokensCss } from '@/lib/tokens-css';

import '../globals.css';
import { firstPaintScript } from '@/lib/first-paint';

const nunito = Nunito_Sans({ subsets: ['latin'], variable: '--font-nunito', display: 'swap' });

// Material Symbols Outlined, cut down to the icons the site uses. Rebuild with `npm run icons`.
const symbols = localFont({
  src: '../fonts/material-symbols-outlined.woff2',
  variable: '--font-symbols',
  display: 'block',
  weight: '500',
});

/** Both languages are built ahead of time: / (English) and /fr (French). */
export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}

/** Pages set their own path in `alternates` with lib/seo.ts `alternatesFor`; this is the home page's. */
export async function generateMetadata(): Promise<Metadata> {
  const lang = await currentLang();
  const { site, meta } = await dict();
  return {
    metadataBase: new URL(site.url),
    title: { default: meta.title, template: '%s · BoshPlus' },
    description: site.description,
    applicationName: site.name,
    alternates: alternatesFor(lang, '/'),
    openGraph: {
      type: 'website',
      siteName: site.name,
      title: meta.title,
      description: site.description,
      url: localize(lang, '/'),
      locale: site.locale,
      alternateLocale: LANGS.filter((l) => l !== lang).map((l) => (l === 'fr' ? 'fr_FR' : 'en_GB')),
    },
    twitter: { card: 'summary_large_image', title: meta.title, description: site.description },
  };
}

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

export default async function RootLayout({ children }: { children: ReactNode }) {
  const lang = await currentLang();
  const d = await dict();
  return (
    <html lang={HTML_LANG[lang]} className={`${nunito.variable} ${symbols.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {/* Home page only (it checks the address): lets the first paint skip the sections below the fold. */}
        <script dangerouslySetInnerHTML={{ __html: firstPaintScript }} />
        <style dangerouslySetInnerHTML={{ __html: tokensCss }} />
      </head>
      <body>
        <LangProvider value={pickClientDict(d)}>
          <Providers>{children}</Providers>
        </LangProvider>
      </body>
    </html>
  );
}
