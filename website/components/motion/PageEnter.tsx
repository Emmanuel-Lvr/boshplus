'use client';

import { useEffect } from 'react';

// The first page of a visit paints without it (the hero has its own entrance, and nothing may delay the first paint).
let firstPage = true;

/**
 * Moving to another page inside the site: the new page's content fades in and rises a little (Web Animations, no
 * library). Next keeps pages you have left mounted but hidden, and shows them again on the way back, so this runs each
 * time a page is shown, not only when it is first built. Skipped with reduced motion. Renders nothing.
 */
export function PageEnter() {
  useEffect(() => {
    if (firstPage) {
      firstPage = false;
      return;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // The page being shown; the ones Next keeps hidden have no layout box.
    const main = [...document.querySelectorAll<HTMLElement>('main#main')].find((el) => el.offsetParent !== null);
    const anim = main?.animate(
      [
        { opacity: 0, transform: 'translateY(10px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 280, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' },
    );
    return () => anim?.cancel();
  }, []);
  return null;
}
