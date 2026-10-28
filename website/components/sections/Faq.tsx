'use client';

import { useEffect, useState } from 'react';

import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { Pill } from '@/components/ui/Pill';
import { useDict } from '@/components/providers/LangProvider';
import { cn } from '@/lib/cn';
import { AnimatePresence, m } from '@/lib/motion';

/** One-open-at-a-time accordion. Each answer has an address (/#faq-price) that opens it directly. */
export function Faq() {
  const { faq, images, site } = useDict();
  const [open, setOpen] = useState<string | null>(faq.items[0].id);

  useEffect(() => {
    const fromHash = () => {
      const id = window.location.hash.replace('#faq-', '');
      if (faq.items.some((f) => f.id === id)) setOpen(id);
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  }, [faq.items]);

  return (
    <section id="faq" aria-labelledby="faq-title" className="border-y-[1.5px] border-line bg-surface px-4 py-14 sm:px-14 sm:py-20">
      <div className="grid items-start gap-12 lg:grid-cols-[0.8fr_1.2fr]">
        <div data-reveal className="flex flex-col gap-4 lg:sticky lg:top-28">
          <Pill tone="ai" icon="help" className="self-start">
            {faq.pill}
          </Pill>
          <h2 id="faq-title" className="text-headline-lg font-black tracking-tight text-ink">
            {faq.headline}
          </h2>
          <p className="text-[17px] leading-[26px] font-semibold text-ink-muted">
            {faq.more}{' '}
            <a href={`mailto:${site.contact.hello}`} className="font-extrabold text-primary">
              {faq.moreLink}
            </a>
            .
          </p>
          <Img src={images.mascot.thinking.src} width={images.mascot.thinking.width} height={images.mascot.thinking.height} alt={images.mascot.thinking.alt} sizes="170px" className="float h-auto w-[170px] max-lg:hidden" />
        </div>
        <ul data-reveal-group className="flex flex-col gap-3">
          {faq.items.map((f) => {
            const isOpen = open === f.id;
            return (
              <li
                key={f.id}
                id={`faq-${f.id}`}
                className={cn(
                  'overflow-hidden rounded-[22px] border-[1.5px] bg-card transition-[border-color,box-shadow] duration-300',
                  isOpen ? 'border-[color-mix(in_srgb,var(--bp-primary-fill)_40%,var(--bp-line))] shadow-[0_4px_0_var(--bp-primary-edge)]' : 'border-line',
                )}
              >
                <h3>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`faq-a-${f.id}`}
                    onClick={() => setOpen(isOpen ? null : f.id)}
                    className="flex w-full items-center justify-between gap-4 px-5.5 py-5 text-left text-lg leading-6 font-extrabold text-ink"
                  >
                    {f.q}
                    <m.span
                      animate={{ rotate: isOpen ? 45 : 0 }}
                      transition={{ type: 'spring', stiffness: 400, damping: 24 }}
                      className={cn('inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full', isOpen ? 'bg-primary-fill text-white' : 'bg-tint text-primary')}
                    >
                      <Icon name="add" size={22} />
                    </m.span>
                  </button>
                </h3>
                <AnimatePresence initial={false}>
                  {isOpen ? (
                    <m.div
                      key="a"
                      id={`faq-a-${f.id}`}
                      role="region"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.3, ease: [0.2, 0.7, 0.2, 1] }}
                    >
                      <p className="px-5.5 pb-5.5 text-[15px] leading-[23px] font-medium text-ink-muted">{f.a}</p>
                    </m.div>
                  ) : null}
                </AnimatePresence>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
