import Link from 'next/link';

import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { Pill } from '@/components/ui/Pill';
import type { LegalDoc } from '@/content';
import { cn } from '@/lib/cn';
import { dict } from '@/lib/dict';
import { localize } from '@/lib/i18n';

const ACCENTS = ['primary', 'ai', 'mint', 'streak', 'rose', 'teal'] as const;
const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

/** Privacy Policy / Terms layout: header, contents (chips on phones, a side list on desktop), numbered sections. */
export async function LegalPage({ doc, kind }: { doc: LegalDoc; kind: 'privacy' | 'terms' }) {
  const { images, site, ui, lang } = await dict();
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-6 border-b-[1.5px] border-line bg-surface px-4 pt-12 pb-10 sm:px-14">
        <div className="flex max-w-3xl flex-col gap-3.5">
          <div className="flex flex-wrap gap-2">
            <Pill tone={kind === 'privacy' ? 'primary' : 'ai'} icon={kind === 'privacy' ? 'shield' : 'gavel'}>
              {doc.tag}
            </Pill>
            <Pill tone="mint">{ui.legal.sameText}</Pill>
          </div>
          <h1 className="text-display font-black tracking-[-0.03em] text-ink">{doc.title}</h1>
          <p className="text-[17px] leading-[26px] font-semibold text-ink-muted">
            {ui.legal.updated} {site.legalUpdated} · {doc.lead}
          </p>
          <nav aria-label={ui.legal.nav} className="flex gap-2 pt-1">
            <Link href={localize(lang, '/privacy')} aria-current={kind === 'privacy' ? 'page' : undefined} className={cn('rounded-full px-4 py-2.5 text-sm font-extrabold no-underline', kind === 'privacy' ? 'tactile bg-primary-fill text-white' : 'bg-tint text-ink')}>
              {ui.legal.privacy}
            </Link>
            <Link href={localize(lang, '/terms')} aria-current={kind === 'terms' ? 'page' : undefined} className={cn('rounded-full px-4 py-2.5 text-sm font-extrabold no-underline', kind === 'terms' ? 'tactile bg-primary-fill text-white' : 'bg-tint text-ink')}>
              {ui.legal.terms}
            </Link>
          </nav>
        </div>
        <Img
          src={(kind === 'privacy' ? images.mascot.parents : images.mascot.exam).src}
          width={(kind === 'privacy' ? images.mascot.parents : images.mascot.exam).width}
          height={(kind === 'privacy' ? images.mascot.parents : images.mascot.exam).height}
          sizes="170px"
          alt=""
          className="float h-auto w-[120px] sm:w-[170px]"
        />
      </header>

      <div className="flex flex-col gap-10 px-4 py-12 sm:px-14 lg:flex-row lg:items-start">
        <nav aria-label={ui.legal.onThisPage} className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 lg:sticky lg:top-28 lg:mx-0 lg:w-[260px] lg:shrink-0 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:rounded-card lg:border-[1.5px] lg:border-line lg:bg-canvas lg:p-4">
          <span className="label hidden px-3 pb-2 text-ink-muted lg:block">{ui.legal.onThisPage}</span>
          {doc.sections.map((s) => (
            <a
              key={s.heading}
              href={`#${slug(s.heading)}`}
              className="inline-flex min-h-10 shrink-0 items-center rounded-full border-[1.5px] border-line bg-card px-3.5 text-sm font-bold whitespace-nowrap text-ink-muted no-underline hover:bg-tint hover:text-ink lg:rounded-xl lg:border-0 lg:bg-transparent lg:whitespace-normal"
            >
              {s.heading}
            </a>
          ))}
        </nav>

        <article className="flex min-w-0 flex-1 flex-col gap-7 rounded-[28px] border-[1.5px] border-line bg-card p-5 sm:p-10">
          <p role="note" className="flex items-start gap-2.5 rounded-2xl border-[1.5px] border-dashed border-xp-edge bg-[color-mix(in_srgb,var(--bp-xp)_16%,var(--bp-card))] px-4 py-3.5 text-sm leading-5 font-bold text-ink">
            <Icon name="edit_note" className="text-xp-ink" />
            {doc.draftNote}
          </p>
          {doc.intro.map((p) => (
            <p key={p} className="text-lg leading-7 font-semibold text-ink">
              {p}
            </p>
          ))}
          {doc.sections.map((s, i) => {
            const accent = ACCENTS[i % ACCENTS.length];
            return (
              <section key={s.heading} id={slug(s.heading)} aria-labelledby={`${slug(s.heading)}-h`} className="flex flex-col gap-3 border-t-[1.5px] border-line pt-6">
                <h2 id={`${slug(s.heading)}-h`} className="flex items-center gap-3 text-[22px] leading-7 font-extrabold text-ink">
                  <span
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-black text-ink"
                    style={{
                      background: `color-mix(in srgb, var(--bp-${accent === 'teal' ? 'subject-economics' : accent === 'primary' ? 'primary-fill' : accent}) 16%, var(--bp-card))`,
                      boxShadow: `0 3px 0 var(--bp-${accent === 'teal' ? 'subject-economics' : accent === 'primary' ? 'primary-fill' : accent})`,
                    }}
                  >
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  {s.heading}
                </h2>
                {s.paragraphs?.map((p) => (
                  <p key={p} className="text-base leading-[26px] font-medium text-ink-muted">
                    {p}
                  </p>
                ))}
                {s.bullets?.length ? (
                  <ul className="flex list-disc flex-col gap-2 pl-5.5 text-base leading-[26px] font-medium text-ink-muted marker:text-primary">
                    {s.bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                ) : null}
                {s.after?.map((p) => (
                  <p key={p} className="text-base leading-[26px] font-medium text-ink-muted">
                    {p}
                  </p>
                ))}
              </section>
            );
          })}
        </article>
      </div>
    </>
  );
}
