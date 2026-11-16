import Link from 'next/link';

import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { SectionHeading } from '@/components/ui/SectionHeading';
import type { Dict, Tone } from '@/content';
import { dict } from '@/lib/dict';
import { cn } from '@/lib/cn';
import { toneVars } from '@/lib/tone';
import { artFor, FeatureIcon } from '@/components/ui/FeatureIcon';

type Words = Pick<Dict, 'images' | 'subjects' | 'ui'>;

function FeatureCard({ f, d }: { f: Dict['features']['big'][number]; d: Words }) {
  const { subjects, ui } = d;
  return (
    <Card as="article" tone={f.tone} edge lift className="group flex min-h-[400px] flex-col gap-4 overflow-hidden p-7 max-lg:min-h-0 max-lg:pb-24">
      <div className="flex items-start justify-between">
        <FeatureIcon icon={f.icon} title={f.title} tone={f.tone} size={60} iconSize={30} />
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
        <ul className="flex max-w-[290px] flex-wrap gap-1.5" aria-label={ui.features.subjects}>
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
            <span className="text-[13px] font-extrabold text-ink">{ui.features.cardQuestion}</span>
            <span className="label text-mint-ink">{ui.features.cardDue}</span>
          </span>
        </div>
      ) : null}
      <Link href={f.href} className="label relative z-10 mt-auto self-start tone-ink no-underline hover:underline">
        {ui.features.explore} ↗<span className="sr-only">: {f.title}</span>
      </Link>
      <span data-speed="-0.12" aria-hidden className="outline-numeral absolute -right-1.5 -bottom-16 text-[200px]">
        {f.n}
      </span>
    </Card>
  );
}

/** One small phone in the sync picture: the same streak, XP and flashcards on both, which is the point. */
function MiniPhone({ avatar, restored, className }: { avatar: string; restored?: boolean; className?: string }) {
  return (
    <div className={cn('relative flex h-[160px] w-[90px] shrink-0 flex-col gap-1.5 rounded-[22px] sm:h-[168px] sm:w-[96px] border-[3px] border-ink bg-card p-2 shadow-[0_6px_0_var(--bp-line)]', className)}>
      <span className="mx-auto h-1.5 w-8 rounded-full bg-ink" />
      <div className="flex items-center justify-between">
        <Img src={avatar} width={22} height={22} alt="" className="h-[22px] w-[22px] rounded-full bg-tint object-cover ring-2 ring-primary/40" />
        <span className="inline-flex items-center gap-0.5 rounded-full bg-streak px-1.5 py-0.5 text-[11px] leading-none font-black text-white shadow-[0_2px_0_var(--bp-streak-edge)]">
          <Icon name="local_fire_department" fill size={12} />
          12
        </span>
      </div>
      <div className="flex flex-col gap-1 rounded-xl bg-primary-fill px-1.5 py-1.5 text-white shadow-[0_2px_0_var(--bp-primary-edge)]">
        <span className="text-[10px] leading-none font-black">+40 XP</span>
        <span className="h-[7px] overflow-hidden rounded-full bg-white/25">
          <span className="block h-full w-2/3 rounded-full bg-xp" />
        </span>
      </div>
      {[0, 1].map((i) => (
        <span key={i} className="flex h-[22px] items-center gap-1 rounded-lg border-[1.5px] border-line bg-card px-1">
          <span className={cn('inline-flex h-3 w-3 shrink-0 items-center justify-center rounded-full text-white', i === 0 ? 'bg-mint' : 'bg-ai')}>
            <Icon name={i === 0 ? 'check' : 'style'} size={9} />
          </span>
          <span className="h-1.5 flex-1 rounded-full bg-ink/30" style={{ maxWidth: `${78 - i * 20}%` }} />
        </span>
      ))}
      {restored ? (
        <span className="absolute -top-2.5 -right-2.5 inline-flex h-7 w-7 items-center justify-center rounded-full border-[2.5px] border-card bg-mint text-white shadow-[0_2px_0_var(--bp-mint-edge)]">
          <Icon name="check" size={16} />
        </span>
      ) : null}
    </div>
  );
}

/** Cloud sync: two phones with the same progress, joined through the cloud by a gently flowing line. */
function SyncArt({ avatar, synced }: { avatar: string; synced: string }) {
  return (
    <div aria-hidden className="flex items-center justify-center py-2 max-sm:mt-2 max-[359px]:-mx-3 max-[359px]:scale-90">
      <MiniPhone avatar={avatar} className="-rotate-3 sm:-rotate-6" />
      <span className="sync-flow h-[3px] w-4 shrink-0 text-primary sm:w-7" />
      <div className="flex flex-col items-center gap-2">
        <span className="relative inline-flex h-14 w-14 items-center justify-center rounded-full bg-primary-fill text-white shadow-[0_4px_0_var(--bp-primary-edge)]">
          <span className="sync-pulse absolute inset-0 rounded-full border-2 border-primary" />
          <Icon name="cloud_sync" fill size={28} />
        </span>
        <span className="label inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--bp-mint)_16%,var(--bp-card))] px-2 py-1 !text-[10px] text-mint-ink">
          <Icon name="check_circle" fill size={12} />
          {synced}
        </span>
      </div>
      <span className="sync-flow h-[3px] w-4 shrink-0 text-primary sm:w-7" />
      <MiniPhone avatar={avatar} restored className="rotate-3 sm:rotate-6" />
    </div>
  );
}

function MoreCard({ f, d }: { f: Dict['features']['more'][number]; d: Words }) {
  const tone = f.tone as Tone;
  const art = 'art' in f && f.art ? d.images.mascot[f.art as 'streak' | 'friends' | 'coding' | 'exam' | 'studyRoom'] : null;
  const wide = 'wide' in f && f.wide;
  // A landscape picture (several characters) gets more room than a single standing Ollie.
  const landscape = !!art && art.width > art.height * 1.2;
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
        // Phones: a compact two-column tile (no picture), except the sync card, which keeps its full width and art.
        'group flex min-h-[200px] flex-col gap-2.5 overflow-hidden p-6 max-sm:min-h-0 max-sm:gap-2 max-sm:p-4',
        wide && 'sm:col-span-2',
        dark && 'border-hero bg-hero text-white',
        art && wide && !landscape && 'sm:pr-44',
        art && wide && landscape && 'sm:pr-64',
        art && !wide && (landscape ? 'sm:pb-40' : 'sm:pb-20'),
        'sync' in f && f.sync && 'max-sm:col-span-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-5',
      )}
    >
      <div className={cn('flex flex-col gap-2.5', 'sync' in f && f.sync && 'sm:flex-[1_1_260px]')}>
        {artFor(f.icon, f.title) ? (
          <Img src={artFor(f.icon, f.title)!} width={56} height={56} alt="" className="h-14 w-14 object-contain max-sm:h-12 max-sm:w-12" />
        ) : (
          <span style={toneVars(dark ? 'teal' : tone)} className="tone-fill tone-shadow inline-flex h-12 w-12 items-center justify-center rounded-full max-sm:h-10 max-sm:w-10">
            <Icon name={f.icon} fill />
          </span>
        )}
        <h3 className={cn('text-lg leading-6 font-extrabold max-sm:text-[15px] max-sm:leading-5', dark ? 'text-white' : 'text-ink')}>{f.title}</h3>
        <p className={cn('text-sm leading-5 font-medium max-sm:text-[13px] max-sm:leading-[18px]', dark ? 'text-[#D9DDFB]' : 'text-ink-muted', !wide && art && 'sm:max-w-[13.2em]')}>{f.body}</p>
        {'chips' in f && f.chips ? (
          <ul className="flex flex-wrap gap-1.5" aria-label={d.ui.features.languages}>
            {f.chips.map((c) => (
              <li key={c} className="rounded-full bg-white/12 px-2.5 py-1 font-mono text-xs font-bold text-white">
                {c}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {'sync' in f && f.sync ? <SyncArt avatar={d.images.mascot.avatar.src} synced={d.ui.features.synced} /> : null}
      {art ? (
        <Img
          src={art.src}
          width={art.width}
          height={art.height}
          alt=""
          sizes={landscape ? '240px' : wide ? '180px' : '100px'}
          className={cn(
            'pointer-events-none absolute h-auto transition-transform duration-500 group-hover:scale-105 max-sm:hidden',
            landscape ? 'right-3 bottom-3 w-[230px] max-sm:w-[210px]' : wide ? 'right-2 bottom-0 w-[170px] max-sm:w-[140px]' : '-right-2.5 -bottom-2.5 w-24',
          )}
        />
      ) : null}
    </Card>
  );
}

export async function Features() {
  const d = await dict();
  const { features } = d;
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
          <FeatureCard key={f.n} f={f} d={d} />
        ))}
      </div>

      <div data-reveal className="flex items-center gap-3.5">
        <h3 className="text-[22px] leading-7 font-black text-ink">{features.moreTitle}</h3>
        <span aria-hidden className="h-[1.5px] flex-1 bg-line" />
      </div>
      <div data-reveal-group className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {features.more.map((f) => (
          <MoreCard key={f.title} f={f} d={d} />
        ))}
      </div>
    </section>
  );
}
