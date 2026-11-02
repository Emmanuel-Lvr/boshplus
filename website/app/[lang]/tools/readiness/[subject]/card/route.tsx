/* eslint-disable @next/next/no-img-element -- ImageResponse draws plain <img> elements; next/image has no place here */
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { ImageResponse } from 'next/og';
import type { NextRequest } from 'next/server';

import { getDict } from '@/content';
import { isLang, localize } from '@/lib/i18n';
import { readinessSubject } from '@/lib/readiness';
import { READINESS_LENGTH } from '@/lib/readiness-length';

const size = { width: 1080, height: 1920 };
const whole = (v: string | null) => (v && /^\d{1,2}$/.test(v) ? Number(v) : NaN);

/**
 * The readiness result as a picture for WhatsApp status (9:16): the subject, Ollie for the verdict, the score, the
 * verdict and where to take the check. Drawn on request from `?score=7&total=10`. Only real subjects and possible scores
 * are drawn, and every word comes from content/, so nobody can make a card that says something else.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ lang: string; subject: string }> }) {
  const { lang, subject: slug } = await params;
  if (!isLang(lang)) return new Response('Not found', { status: 404 });
  const s = readinessSubject(slug, lang);
  if (!s) return new Response('Not found', { status: 404 });
  const total = whole(request.nextUrl.searchParams.get('total'));
  const score = whole(request.nextUrl.searchParams.get('score'));
  if (!(total >= 1 && total <= READINESS_LENGTH && score >= 0 && score <= total)) return new Response('Bad score', { status: 400 });

  const { tools, site } = getDict(lang);
  const w = tools.readiness;
  // Same verdict as the result on the page (ReadinessCheck).
  const band = w.bands.find((b) => score >= b.min) ?? w.bands[w.bands.length - 1];
  const mood = band.min >= 8 ? 'ready' : band.min >= 5 ? 'onway' : 'build';

  // PNG copies of the result poses (the renderer can't read WebP), and Nunito Sans Black, the site's heading face. Paths
  // stay literal so the build bundles only these files with the route.
  const [ollie, logo, font] = await Promise.all([
    readFile(path.join(process.cwd(), 'public/og', `result-${mood}.png`)),
    readFile(path.join(process.cwd(), 'public/logo.png')),
    readFile(path.join(process.cwd(), 'app/fonts/nunito-sans-black.ttf')),
  ]);
  const data = (b: Buffer) => `data:image/png;base64,${b.toString('base64')}`;
  const where = `${new URL(site.url).host}${localize(lang, '/tools/readiness')}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '110px 80px 120px',
          color: 'white',
          fontFamily: 'Nunito Sans',
          backgroundImage: 'linear-gradient(165deg, #2F3A85 0%, #3D5AFE 55%, #7C4DFF 100%)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
          <img src={data(logo)} width={92} height={91} alt="" />
          <span style={{ fontSize: 60 }}>BoshPlus</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%' }}>
          <span style={{ display: 'flex', padding: '14px 34px', borderRadius: 999, background: 'rgba(255,255,255,0.16)', fontSize: 46, textAlign: 'center' }}>
            {`${s.level} ${s.name}`}
          </span>
          <img src={data(ollie)} height={560} alt="" style={{ marginTop: 50, objectFit: 'contain', width: 600 }} />
          <div style={{ display: 'flex', alignItems: 'flex-end', marginTop: 30, lineHeight: 1 }}>
            <span style={{ fontSize: 250, letterSpacing: -8 }}>{score}</span>
            <span style={{ fontSize: 110, paddingBottom: 28, color: '#D9DDFB' }}>{`/${total}`}</span>
          </div>
          <span style={{ display: 'flex', marginTop: 10, fontSize: 92, color: '#FFD24A', textAlign: 'center', lineHeight: 1.05, letterSpacing: -2 }}>{band.title}</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 22 }}>
          <span style={{ fontSize: 40, color: '#E2DFFF', textAlign: 'center' }}>{w.card.cta}</span>
          <span style={{ display: 'flex', padding: '20px 40px', borderRadius: 999, background: 'white', color: '#2F3A85', fontSize: 42 }}>{where}</span>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [{ name: 'Nunito Sans', data: font, weight: 900, style: 'normal' }],
      // Same inputs, same picture: browsers keep it a day, Vercel's CDN until the next deploy.
      headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=31536000' },
    },
  );
}
