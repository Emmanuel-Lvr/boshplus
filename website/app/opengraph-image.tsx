import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { ImageResponse } from 'next/og';

import { hero } from '@/content';

export const alt = 'BoshPlus: study smarter, pass your exams';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/** The social share card: Ollie waving on the indigo-to-purple gradient, with the hero headline. */
export default async function OgImage() {
  const ollie = await readFile(path.join(process.cwd(), 'public/mascot/mascot-celebrate.png'));
  const logo = await readFile(path.join(process.cwd(), 'public/logo.png'));
  const src = (b: Buffer) => `data:image/png;base64,${b.toString('base64')}`;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: 'linear-gradient(120deg, #3D5AFE 0%, #5E25E1 60%, #7C4DFF 100%)', padding: 64, color: 'white', fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <img src={src(logo)} width={72} height={72} alt="" />
            <span style={{ fontSize: 40, fontWeight: 900 }}>BoshPlus</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', fontSize: 84, fontWeight: 900, lineHeight: 1.02, letterSpacing: -2 }}>
            <span>{hero.headline[0]}</span>
            <span>
              {hero.headline[1]} {hero.headline[2]}
            </span>
          </div>
          <span style={{ display: 'flex', fontSize: 28, color: '#E2DFFF' }}>O Level · A Level · HND · AI tutor · streaks & XP</span>
        </div>
        <img src={src(ollie)} width={420} height={401} alt="" style={{ alignSelf: 'flex-end' }} />
      </div>
    ),
    size,
  );
}
