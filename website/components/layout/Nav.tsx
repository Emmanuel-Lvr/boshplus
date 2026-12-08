'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { isPublished } from '@/lib/published';
import { useDict } from '@/components/providers/LangProvider';
import { cn } from '@/lib/cn';
import { localize, splitPath } from '@/lib/i18n';
import { AnimatePresence, m } from '@/lib/motion';

import { ScrollProgress } from './ScrollProgress';
import { ThemeToggle } from './ThemeToggle';

/** Scroll spy: the last menu section whose top has passed 40% of the screen. */
function useActiveSection(enabled: boolean, SECTION_IDS: string[]) {
  const [active, setActive] = useState('top');
  useEffect(() => {
    if (!enabled) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = window.innerHeight * 0.4;
      let current = SECTION_IDS[0];
      for (const id of SECTION_IDS) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= line) current = id;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [enabled, SECTION_IDS]);
  return active;
}

export function Nav({ active: forced }: { active?: string }) {
  const { images, site, nav, ui, lang } = useDict();
  const appIsPublished = isPublished(site.stores);
  // Until the app is in the stores, the one thing to do is join the waitlist, so the button says so.
  const cta = appIsPublished ? nav.download : nav.waitlist;
  const pathname = usePathname();
  const { path } = splitPath(pathname);
  const onHome = path === '/';
  const [sectionIds] = useState(() => nav.links.map((l) => l.id));
  const spied = useActiveSection(onHome, sectionIds);
  // The same page in the other language: /support ↔ /fr/support.
  const otherLang = lang === 'en' ? 'fr' : 'en';
  const otherHref = localize(otherLang, path);
  const active = forced ?? (onHome ? spied : '');
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // The phone's status bar takes the page's theme colour. Once the solid header shows, give it the header's colour so the
  // strip above it doesn't read as an empty pale band; at the top it stays the page colour. Follows the light/dark toggle.
  useEffect(() => {
    const paint = () => {
      const color = getComputedStyle(document.documentElement).getPropertyValue(scrolled ? '--bp-card' : '--bp-canvas').trim();
      if (color) document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', color));
    };
    paint();
    const themeChange = new MutationObserver(paint);
    themeChange.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => themeChange.disconnect();
  }, [scrolled]);

  const close = useCallback(() => {
    setOpen(false);
    menuButton.current?.focus();
  }, []);

  // Mobile sheet: lock page scroll, close on Escape, keep Tab inside the sheet.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const first = sheet.current?.querySelector<HTMLElement>('a,button');
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === 'Tab' && sheet.current) {
        const items = [...sheet.current.querySelectorAll<HTMLElement>('a,button')];
        const firstEl = items[0];
        const lastEl = items[items.length - 1];
        if (e.shiftKey && document.activeElement === firstEl) {
          e.preventDefault();
          lastEl.focus();
        } else if (!e.shiftKey && document.activeElement === lastEl) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, close]);

  return (
    <header
      className={cn(
        'sticky top-0 z-40 border-b-[1.5px] transition-[background-color,border-color,box-shadow] duration-300',
        scrolled
          // A blurred sticky bar is re-blurred on every scroll frame, which stutters on mid-range phones: a near-solid bar
          // on small screens (solid, so headings scrolling under it don't show through), the frosted look only from lg up.
          ? 'border-line bg-card shadow-[0_8px_30px_rgba(47,58,133,0.08)] lg:bg-card/80 lg:backdrop-blur-xl'
          : 'border-transparent bg-card/0',
      )}
    >
      <a
        href="#main"
        className="sr-only-focusable absolute top-3 left-3 z-50 rounded-full bg-primary-fill px-4 py-2 font-extrabold text-white"
      >
        {nav.skip}
      </a>
      <nav aria-label={ui.nav.main} className="flex items-center justify-between gap-4 px-4 py-3 sm:px-8">
        <Link href={localize(lang, '/')} className="flex items-center gap-2.5 rounded-xl text-ink no-underline" aria-label={ui.nav.home}>
          <Img src={images.logo.src} width={44} height={44} alt="" className="h-10 w-10 object-contain sm:h-11 sm:w-11" priority />
          <span className="text-[21px] font-black tracking-tight sm:text-[22px]">
            Bosh<span className="text-primary">Plus</span>
          </span>
        </Link>

        <ul className="hidden items-center gap-1 rounded-full border-[1.5px] border-line bg-canvas p-1.5 xl:flex">
          {nav.links.map((l) => {
            const isActive = active === l.id;
            return (
              <li key={l.id} className="relative">
                {isActive ? (
                  <m.span
                    layoutId="nav-active"
                    className="tactile absolute inset-0 rounded-full bg-primary-fill"
                    style={{ ['--edge' as string]: 'var(--bp-primary-edge)' }}
                    transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                  />
                ) : null}
                <Link
                  href={l.href}
                  aria-current={isActive ? (onHome ? 'location' : 'page') : undefined}
                  className={cn(
                    'relative z-10 block rounded-full px-3.5 py-2.5 2xl:px-[18px] text-[15px] font-bold whitespace-nowrap no-underline transition-colors',
                    isActive ? 'text-white' : 'text-ink-muted hover:bg-tint hover:text-ink',
                  )}
                >
                  {l.label}
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center gap-2">
          <Link
            href={nav.support.href}
            aria-current={forced === 'support' ? 'page' : undefined}
            className={cn(
              'hidden items-center gap-1.5 rounded-full px-3.5 py-2.5 text-[15px] font-extrabold no-underline sm:inline-flex',
              forced === 'support' ? 'bg-rose text-night' : 'bg-[color-mix(in_srgb,var(--bp-rose)_10%,var(--bp-card))] text-rose-ink',
            )}
          >
            <Icon name="favorite" fill size={20} />
            {nav.support.label}
          </Link>
          <Link
            href={otherHref}
            hrefLang={otherLang}
            lang={otherLang}
            aria-label={ui.language.aria}
            title={ui.language.other}
            className="tactile-sm hidden h-11 min-w-11 items-center justify-center rounded-full border-[1.5px] border-line bg-card px-3 text-sm font-black text-ink no-underline sm:inline-flex"
          >
            {ui.language.otherShort}
          </Link>
          <ThemeToggle />
          <Button href={cta.href} size="sm" icon={appIsPublished ? 'download' : 'notifications_active'} aria-label={cta.label} className="max-sm:w-11 max-sm:px-0">
            <span className="max-sm:sr-only">{cta.label}</span>
          </Button>
          <button
            ref={menuButton}
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? ui.nav.closeMenu : ui.nav.openMenu}
            className="tactile-sm inline-flex h-11 w-11 items-center justify-center rounded-full border-[1.5px] border-line bg-card text-ink xl:hidden"
          >
            <Icon name={open ? 'close' : 'menu'} />
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {open ? (
          <>
            <m.div
              key="scrim"
              className="fixed inset-0 top-[69px] z-30 bg-night/50 xl:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={close}
              aria-hidden
            />
            <m.div
              key="sheet"
              id="mobile-menu"
              ref={sheet}
              role="dialog"
              aria-modal="true"
              aria-label={ui.nav.menu}
              className="absolute inset-x-3 top-[calc(100%+8px)] z-40 flex flex-col gap-0.5 rounded-[28px] border-[1.5px] border-line bg-card p-3 shadow-[0_30px_60px_rgba(20,20,43,0.25)] sm:left-auto sm:w-[380px] xl:hidden"
              initial={{ opacity: 0, y: -16, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            >
              {nav.links.map((l, i) => {
                const isActive = active === l.id;
                return (
                  <m.div key={l.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.03 * i }}>
                    <Link
                      href={l.href}
                      onClick={() => setOpen(false)}
                      className={cn(
                        'flex min-h-12 items-center justify-between rounded-[18px] px-4 text-lg font-extrabold no-underline',
                        isActive ? 'tactile bg-primary-fill text-white' : 'text-ink hover:bg-tint',
                      )}
                    >
                      {l.label}
                      <Icon name={isActive ? 'arrow_forward' : 'chevron_right'} className={isActive ? '' : 'text-ink-muted'} />
                    </Link>
                  </m.div>
                );
              })}
              <Link
                href={nav.support.href}
                onClick={() => setOpen(false)}
                className="flex min-h-12 items-center justify-between rounded-[18px] px-4 text-lg font-extrabold text-rose-ink no-underline hover:bg-tint"
              >
                <span className="inline-flex items-center gap-2">
                  <Icon name="favorite" fill />
                  {ui.nav.supportLong}
                </span>
                <Icon name="chevron_right" />
              </Link>
              <Link
                href={otherHref}
                hrefLang={otherLang}
                lang={otherLang}
                onClick={() => setOpen(false)}
                className="flex min-h-12 items-center justify-between rounded-[18px] px-4 text-lg font-extrabold text-ink no-underline hover:bg-tint"
              >
                <span className="inline-flex items-center gap-2">
                  <Icon name="translate" className="text-primary" />
                  {ui.language.other}
                </span>
                <Icon name="chevron_right" />
              </Link>
              <div className="pt-2">
                <Button href={nav.download.href} size="lg" icon="download" className="w-full" onClick={() => setOpen(false)}>
                  {ui.nav.getApp}
                </Button>
              </div>
            </m.div>
          </>
        ) : null}
      </AnimatePresence>
      <ScrollProgress />
    </header>
  );
}
