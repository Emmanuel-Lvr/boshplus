'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Img } from '@/components/ui/Img';
import { useDict } from '@/components/providers/LangProvider';
import { isPublished } from '@/lib/published';
import { localize } from '@/lib/i18n';
import { useLazyGSAP } from '@/lib/gsap-lazy';
import { AnimatePresence, m } from '@/lib/motion';

/**
 * Phones only: once the hero has scrolled away, a slim "Get the app" bar slides up from the bottom, and it
 * steps aside again from the real call to action (the waitlist banner) to the end of the page.
 */
export function MobileGetApp() {
  const { images, site, ui, lang } = useDict();
  const appIsPublished = isPublished(site.stores);
  const [pastHero, setPastHero] = useState(false);
  const [atCta, setAtCta] = useState(false);

  useLazyGSAP(({ ScrollTrigger }) => {
    const hero = ScrollTrigger.create({
      trigger: '#top',
      start: 'bottom 20%',
      onEnter: () => setPastHero(true),
      onLeaveBack: () => setPastHero(false),
    });
    const cta = ScrollTrigger.create({
      trigger: '#waitlist',
      start: 'top bottom',
      // Stays hidden down through the footer too, so it never covers the footer's links or newsletter form.
      onEnter: () => setAtCta(true),
      onLeaveBack: () => setAtCta(false),
    });
    return () => {
      hero.kill();
      cta.kill();
    };
  });

  const show = pastHero && !atCta;
  return (
    <AnimatePresence>
      {show ? (
        <m.div
          initial={{ y: 120 }}
          animate={{ y: 0 }}
          exit={{ y: 120 }}
          transition={{ type: 'spring', stiffness: 380, damping: 34 }}
          className="fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-50 flex items-center gap-3 rounded-full border-[1.5px] border-glass-line bg-card p-2 pl-2 shadow-[0_16px_40px_rgba(20,20,43,0.25)] lg:hidden"
        >
          {/* The art is a bust cut off at the bottom and left: it only reads well inside a circle. */}
          <span className="inline-flex h-11 w-11 shrink-0 overflow-hidden rounded-full border-2 border-card bg-tint shadow-[0_2px_0_var(--bp-line)]">
            <Img src={images.mascot.avatar.src} width={44} height={44} alt="" className="h-full w-full object-cover" />
          </span>
          <span className="flex-1 text-sm leading-tight font-extrabold text-ink">
            {appIsPublished ? ui.getAppBar.published : ui.getAppBar.soon}
          </span>
          <Button href={localize(lang, appIsPublished ? '/#download' : '/#waitlist')} size="sm" icon={appIsPublished ? 'download' : 'notifications'}>
            {appIsPublished ? ui.getAppBar.get : ui.getAppBar.join}
          </Button>
        </m.div>
      ) : null}
    </AnimatePresence>
  );
}
