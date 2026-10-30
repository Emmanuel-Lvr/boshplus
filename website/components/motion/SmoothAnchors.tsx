'use client';

import { useEffect } from 'react';

const samePath = (a: string, b: string) => a.replace(/\/$/, '') === b.replace(/\/$/, '');

/**
 * Links to a section of the page you are on ("/#pricing" while on the home page) glide there instead of jumping. This
 * replaces CSS `scroll-behavior: smooth`, which made GSAP's snapping stutter. With reduced motion they jump. The
 * listener runs before Next's <Link>, which then leaves the click alone. Focus moves to the section, as with a plain
 * anchor, so the next Tab continues from there. Renders nothing.
 */
export function SmoothAnchors() {
  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.('a[href]');
      if (!(link instanceof HTMLAnchorElement) || (link.target && link.target !== '_self')) return;
      const url = new URL(link.href);
      if (!url.hash || url.origin !== location.origin || !samePath(url.pathname, location.pathname)) return;
      const target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
      if (!target) return;
      e.preventDefault();
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
      if (location.hash !== url.hash) history.pushState(history.state, '', url.hash);
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    }
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
  return null;
}
