import type { ReactNode } from 'react';

import { OllieWave } from '@/components/motion/OllieWave';
import { PageEnter } from '@/components/motion/PageEnter';
import { ScrollFx } from '@/components/motion/ScrollFx';
import { SmoothAnchors } from '@/components/motion/SmoothAnchors';

import { Footer } from './Footer';
import { MobileGetApp } from './MobileGetApp';
import { Nav } from './Nav';
import { ScrollProgress } from './ScrollProgress';

/**
 * The page fills the whole window, edge to edge, with the sticky nav at the top and the footer at the bottom.
 */
export function SiteFrame({ children, active, getAppBar = false }: { children: ReactNode; active?: string; getAppBar?: boolean }) {
  return (
    <>
      <ScrollProgress />
      <div className="relative min-h-dvh overflow-clip bg-card">
        <Nav active={active} />
        <main id="main" tabIndex={-1} className="outline-none">
          {children}
        </main>
        <Footer />
      </div>
      {getAppBar ? <MobileGetApp /> : null}
      <ScrollFx />
      <SmoothAnchors />
      <OllieWave />
      <PageEnter />
    </>
  );
}
