import Link from 'next/link';

import { Card, IconCircle } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { features, images, subjects, type Tone } from '@/content';
import { cn } from '@/lib/cn';
import { toneVars } from '@/lib/tone';

const ART = {
  streak: images.mascot.streak,
  friends: images.mascot.friends,
  coding: images.mascot.coding,
  exam: images.mascot.exam,
} as const;

function FeatureCard({ f }: { f: (typeof features.big)[number] }) {
  return (
    <Card as="article" tone={f.tone} edge lift className="group flex min-h-[400px] flex-col gap-4 overflow-hidden p-7 max-lg:min-h-0 max-lg:pb-24">
      <div className="flex items-start justify-between">
        <IconCircle tone={f.tone} size={60}>
          <Icon name={f.icon} fill size={30} />
        </IconCircle>
        <span
          aria-hidden
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border-[1.5px] border-line text-ink transition-transform duration-300 group-hover:rotate-45 motion-reduce:transition-none"
        >
          <Icon name="north_east" size={22} />
        </span>
      </div>
      <h3 className="text-2xl leading-[30px] font-black text-ink">{f.title}</h3>
      <p className="max-w-[18em] text-[15px] leading-[22px] font-medium text-ink-muted">{f.body}</p>
      {'chips' in f && f.chips ? (
        <ul className="flex max-w-[290px] flex-wrap gap-1.5" aria-label="Subjects">
          {f.chips.map((c) => {
            const subject = subjects.items.find((s) => s.name === c);
            return (
              <li
                key={c}
                className="rounded-full px-2.5 py-1 text-xs font-extrabold text-ink"
                style={{ background: `color-mix(in srgb, var(--bp-subject-${subject?.color ?? 'maths'}) 16%, var(--bp-card))` }}
              >
                {c}
              </li>
            );
          })}
        </ul>
      ) : null}
      {f.n === '02' ? (
        <div className="flex max-w-[260px] flex-col gap-2" aria-hidden>
          <span className="flex items-center gap-2 rounded-full bg-[color-mix(in_srgb,var(--bp-mint)_14%,var(--bp-card))] px-3 py-2 text-[13px] font-extrabold text-ink shadow-[0_3px_0_var(--bp-mint-edge)]">
            <Icon name="check_circle" fill size={18} className="text-mint-ink" />v = fλ
          </span>
          <span className="flex items-center gap-2 rounded-full border-[1.5px] border-line bg-card px-3 py-2 text-[13px] font-bold text-ink-muted">
            <Icon name="radio_button_unchecked" size={18} />v = f / λ
          </span>
        </div>
      ) : null}
      {f.n === '03' ? (
        <div className="relative h-[70px] max-w-60" aria-hidden>
          <span className="absolute top-1.5 left-3.5 h-14 w-[200px] rotate-[4deg] rounded-2xl border-[1.5px] border-line bg-[color-mix(in_srgb,var(--bp-mint)_10%,var(--bp-card))]" />
          <span className="absolute top-0 left-0 flex h-[58px] w-[210px] items-center justify-between rounded-2xl border-[1.5px] border-line bg-card px-3.5 shadow-[0_3px_0_var(--bp-mint-edge)]">
            <span className="text-[13px] font-extrabold text-ink">What is mitosis?</span>
            <span className="label text-mint-ink">Due today</span>
          </span>
        </div>
      ) : null}
      <Link href={f.href} className="label relative z-10 mt-auto self-start tone-ink no-underline hover:underline">
        Explore ↗<span className="sr-only">: {f.title}</span>
      </Link>
      <span data-speed="-0.12" aria-hidden className="outline-numeral absolute -right-1.5 -bottom-16 text-[200px]">
        {f.n}
      </span>
    </Card>
  );
}

function MoreCard({ f }: { f: (typeof features.more)[number] }) {
  const tone = f.tone as Tone;
  const art = 'art' in f && f.art ? ART[f.art as keyof typeof ART] : null;
  const wide = 'wide' in f && f.wide;
  const dark = tone === 'hero';
  return (
    <Card
      as="article"
      tone={tone}
      tinted={!dark}
      plain={dark}
      edge
      lift
      className={cn(
        'group flex min-h-[200px] flex-col gap-2.5 overflow-hidden p-6 max-sm:min-h-[150px]',
        wide && 'sm:col-span-2',
        dark && 'border-hero bg-hero text-white',
        art && wide && 'pr-44 max-sm:pr-6 max-sm:pb-40',
        art && !wide && 'pb-20',
        'sync' in f && f.sync && 'sm:flex-row sm:flex-wrap sm:items-center sm:gap-5',
      )}
    >
      <div className="flex flex-[1_1_260px] flex-col gap-2.5">
        <span style={toneVars(dark ? 'teal' : tone)} className="tone-fill tone-shadow inline-flex h-12 w-12 items-center justify-center rounded-full">
          <Icon name={f.icon} fill />
        </span>
        <h3 className={cn('text-lg leading-6 font-extrabold', dark ? 'text-white' : 'text-ink')}>{f.title}</h3>
        <p className={cn('text-sm leading-5 font-medium', dark ? 'text-[#D9DDFB]' : 'text-ink-muted', !wide && art && 'max-w-[13.2em]')}>{f.body}</p>
        {'chips' in f && f.chips ? (
          <ul className="flex flex-wrap gap-1.5" aria-label="Languages">
            {f.chips.map((c) => (
              <li key={c} className="rounded-full bg-white/12 px-2.5 py-1 font-mono text-xs font-bold text-white">
                {c}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {'sync' in f && f.sync ? (
        <div aria-hidden className="flex items-center gap-2.5">
          <span className="inline-flex h-[92px] w-14 items-center justify-center rounded-[14px] border-[3px] border-ink bg-card">
            <Img src="/logo.png" width={30} height={30} alt="" className="h-[30px] w-[30px] object-contain" />
          </span>
          <Icon name="sync_alt" size={28} className="text-primary" />
          <span className="inline-flex h-[92px] w-14 items-center justify-center rounded-[14px] border-[3px] border-ink bg-card">
            <Img src="/logo.png" width={30} height={30} alt="" className="h-[30px] w-[30px] object-contain" />
          </span>
        </div>
      ) : null}
      {art ? (
        <Img
          src={art.src}
          width={art.width}
          height={art.height}
          alt=""
          sizes={wide ? '180px' : '100px'}
          className={cn(
            'pointer-events-none absolute h-auto transition-transform duration-500 group-hover:scale-105',
            wide ? 'right-2 bottom-0 w-[170px] max-sm:w-[140px]' : '-right-2.5 -bottom-2.5 w-24',
          )}
        />
      ) : null}
    </Card>
  );
}

export function Features() {
  return (
    <section id="features" aria-labelledby="features-title" className="relative flex flex-col gap-12 px-4 py-20 sm:px-14 sm:py-24">
      <SectionHeading
        id="features-title"
        align="split"
        pill={features.pill}
        pillIcon="widgets"
        intro={features.intro}
        title={
          <span data-split>
            {features.headline[0]}
            <span className="text-ai">{features.headline[1]}</span>
            {features.headline[2]}
          </span>
        }
      />

      <div data-reveal-group className="grid gap-5 lg:grid-cols-3">
        {features.big.map((f) => (
          <FeatureCard key={f.n} f={f} />
        ))}
      </div>

      <div data-reveal className="flex items-center gap-3.5">
        <h3 className="text-[22px] leading-7 font-black text-ink">{features.moreTitle}</h3>
        <span aria-hidden className="h-[1.5px] flex-1 bg-line" />
      </div>
      <div data-reveal-group className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {features.more.map((f) => (
          <MoreCard key={f.title} f={f} />
        ))}
      </div>
    </section>
  );
}
