import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { ImageResponse } from 'next/og';

import { getDict } from '@/content';
import { isLang } from '@/lib/i18n';

export const alt = 'BoshPlus';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/**
 * The social share card: the designed banner (Ollie waving on the indigo-to-purple gradient, public/og/og-background.jpg)
 * with the logo, the hero headline and the tagline written on its empty left side, in the page's language.
 */
export default async function OgImage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const { hero, meta } = getDict(isLang(lang) ? lang : 'en');
  const background = await readFile(path.join(process.cwd(), 'public/og/og-background.jpg'));
  const logo = await readFile(path.join(process.cwd(), 'public/logo.png'));
  // Nunito Sans Black, the site's heading face (app/fonts, OFL), so the card matches the page.
  const font = await readFile(path.join(process.cwd(), 'app/fonts/nunito-sans-black.ttf'));
  const data = (b: Buffer, type: string) => `data:${type};base64,${b.toString('base64')}`;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', color: 'white', fontFamily: 'Nunito Sans' }}>
        <img src={data(background, 'image/jpeg')} width={1200} height={630} alt="" style={{ position: 'absolute', top: 0, left: 0 }} />
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: 700, height: '100%', padding: '60px 0 60px 64px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <img src={data(logo, 'image/png')} width={68} height={68} alt="" />
            <span style={{ fontSize: 38, fontWeight: 900 }}>BoshPlus</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', fontSize: 76, fontWeight: 900, lineHeight: 1.04, letterSpacing: -2 }}>
            <span>{hero.headline[0]}</span>
            <span>{hero.headline[1]}</span>
            <span style={{ color: '#FFD24A' }}>{hero.headline[2]}</span>
          </div>
          <span style={{ display: 'flex', fontSize: 23, color: '#E2DFFF', whiteSpace: 'nowrap' }}>{meta.ogTagline}</span>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: 'Nunito Sans', data: font, weight: 900, style: 'normal' }] },
  );
}
