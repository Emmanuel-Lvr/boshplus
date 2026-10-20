import type { ReactNode } from 'react';

import { ScrollFx } from '@/components/motion/ScrollFx';

import { Footer } from './Footer';
import { MobileGetApp } from './MobileGetApp';
import { Nav } from './Nav';
import { ScrollProgress } from './ScrollProgress';

/**
 * The page sits in a big rounded frame floating over the pastel mesh (full-bleed on phones), with the
 * sticky nav at the top and the footer at the bottom.
 */
export function SiteFrame({ children, active, getAppBar = false }: { children: ReactNode; active?: string; getAppBar?: boolean }) {
  return (
    <>
      <ScrollProgress />
      <div className="px-0 pb-0 sm:px-6 sm:pt-6 sm:pb-10 lg:px-10 lg:pt-8">
        <div className="relative mx-auto max-w-[1360px] overflow-clip bg-card shadow-[0_30px_80px_rgba(47,58,133,0.12)] ring-[1.5px] ring-line sm:rounded-frame">
          <Nav active={active} />
          <main id="main" tabIndex={-1} className="outline-none">
            {children}
          </main>
          <Footer />
        </div>
      </div>
      {getAppBar ? <MobileGetApp /> : null}
      <ScrollFx />
    </>
  );
}
