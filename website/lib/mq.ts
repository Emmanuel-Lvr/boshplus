/** gsap.matchMedia() conditions shared by every section. */
export const MQ = {
  motion: '(prefers-reduced-motion: no-preference)',
  reduce: '(prefers-reduced-motion: reduce)',
  desktop: '(min-width: 1024px)',
  mobile: '(max-width: 1023px)',
  /** The app tour pins only where it fits on screen (same as the `pin:` variant in app/globals.css). */
  pin: '(min-width: 1024px) and (min-height: 760px)',
} as const;
