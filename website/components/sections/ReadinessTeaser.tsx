import Link from 'next/link';

import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { Pill } from '@/components/ui/Pill';
import { dict } from '@/lib/dict';
import { localize } from '@/lib/i18n';
import { readinessSubjects } from '@/lib/readiness';

/** Home: an invitation to the free GCE readiness check (/tools/readiness), with a shortcut to each subject's check. */
export async function ReadinessTeaser() {
  const { tools, images, lang } = await dict();
  const w = tools.readiness;
  const subjects = readinessSubjects(lang);
  return (
    <section id="readiness" aria-labelledby="readiness-title" className="px-3 pt-6 sm:px-8">
      <div
        data-reveal
        className="relative flex flex-wrap items-center gap-8 overflow-hidden rounded-[32px] border-2 border-xp bg-[color-mix(in_srgb,var(--bp-xp)_14%,var(--bp-card))] p-6 sm:p-10"
      >
        <span data-ollie className="shrink-0 max-sm:absolute max-sm:top-4 max-sm:right-4">
          <Img src={images.mascot.readiness.src} width={images.mascot.readiness.width} height={images.mascot.readiness.height} alt="" sizes="170px" className="float block h-auto w-[84px] sm:w-[170px]" />
        </span>
        <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-3.5">
          <Pill tone="xp" icon="fact_check" className="self-start">
            {w.teaser.pill}
          </Pill>
          <h2 id="readiness-title" className="text-headline-lg font-black tracking-tight text-ink max-sm:pr-24">
            {w.teaser.title}
          </h2>
          <p className="max-w-[34em] text-[17px] leading-[26px] font-semibold text-ink-muted">{w.teaser.body}</p>
          <Button href={localize(lang, '/tools/readiness')} variant="premium" size="lg" icon="play_arrow" iconFill className="mt-1 self-start max-sm:w-full">
            {w.teaser.cta}
          </Button>
        </div>
        {/* Shortcuts straight to a subject's check; on phones the button's subject picker is enough. */}
        <ul className="flex flex-[1_1_280px] flex-wrap gap-2 max-sm:hidden" aria-label={w.pick}>
          {subjects.map((s) => (
            <li key={s.slug}>
              <Link
                href={localize(lang, `/tools/readiness/${s.slug}`)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border-[1.5px] border-line bg-card px-3.5 py-2 text-sm font-extrabold text-ink no-underline shadow-[0_2px_0_var(--bp-line)] hover:border-xp-edge"
              >
                <span className="label !text-[10px] text-ink-muted">{s.level}</span>
                {s.name}
                <Icon name="arrow_forward" size={16} className="text-primary" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
