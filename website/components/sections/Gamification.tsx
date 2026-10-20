import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { gamification as g, images, type Img as ImageData } from '@/content';
import { cn } from '@/lib/cn';

import { GamificationFx } from './GamificationFx';

const fmt = (n: number) => Math.round(n).toLocaleString('en');

/**
 * Live-looking game components, rendered on the server. On first view GamificationFx (GSAP) throws confetti,
 * counts the streak and XP up, fills the XP bar, pops the rank badges and slides the league in. The final
 * values are in the HTML, so nothing is lost without JavaScript or with reduced motion.
 */
export function Gamification() {
  return (
    <section
      id="game"
      aria-labelledby="game-title"
      className="relative flex flex-col gap-10 overflow-hidden border-y-[1.5px] border-line bg-surface px-4 py-20 sm:px-14"
    >
      <SectionHeading id="game-title" align="center" pill={g.pill} pillIcon="sports_esports" tone="streak" title={<span data-split>{g.headline}</span>} />

      <div data-game-grid className="relative grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card tone="streak" edge lift className="flex flex-col gap-3.5 p-5.5">
          <div className="flex items-center gap-3">
            <Icon name="local_fire_department" fill size={56} className="text-streak motion-safe:animate-pulse" />
            <div className="flex flex-col">
              <span data-count="streak" className="text-[40px] leading-none font-black text-ink tabular-nums">
                {g.streak.days}
              </span>
              <span className="text-[13px] font-extrabold text-ink-muted">{g.streak.label}</span>
            </div>
          </div>
          <ol className="grid grid-cols-7 gap-1" aria-label={`This week: ${g.streak.doneDays} of 7 days done`}>
            {g.streak.week.map((day, i) => {
              const done = i < g.streak.doneDays;
              return (
                <li key={`${day}-${i}`} className="flex flex-col items-center gap-1">
                  <span
                    data-day
                    className={cn('inline-flex h-7 w-7 items-center justify-center rounded-full', done ? 'bg-streak text-night shadow-[0_2px_0_var(--bp-streak-edge)]' : 'bg-line')}
                  >
                    {done ? <Icon name="local_fire_department" fill size={16} /> : null}
                  </span>
                  <span className="text-[10px] font-extrabold text-ink-muted">{day}</span>
                </li>
              );
            })}
          </ol>
          <p className="text-[13px] leading-[18px] font-semibold text-ink-muted">{g.streak.note}</p>
        </Card>

        <Card tone="xp" edge lift className="flex flex-col gap-3.5 p-5.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--bp-xp)_22%,var(--bp-card))] px-3 py-1.5 text-[13px] font-black text-ink shadow-[0_3px_0_var(--bp-xp-edge)]">
              <Icon name="bolt" fill size={18} className="text-xp-ink" />
              <span data-count="xp" className="tabular-nums">
                {fmt(g.xp.total)} XP
              </span>
            </span>
            <span className="text-xs font-extrabold text-ink-muted">Level {g.xp.level}</span>
          </div>
          <div
            role="progressbar"
            aria-label={`XP to level ${g.xp.level + 1}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(g.xp.progress * 100)}
            className="h-[18px] overflow-hidden rounded-full bg-tint shadow-[inset_0_2px_0_rgba(20,20,43,0.06)]"
          >
            <div style={{ width: `${g.xp.progress * 100}%` }} className="h-full">
              <div data-xp-fill className="h-full origin-left rounded-full bg-xp shadow-[inset_0_-4px_0_var(--bp-xp-edge)]" />
            </div>
          </div>
          <span className="text-xs font-extrabold text-ink-muted">{g.xp.toNext}</span>
          <dl className="flex flex-col gap-1.5">
            {g.xp.rules.map((r) => (
              <div key={r.label} className="flex justify-between text-[13px] font-bold text-ink">
                <dt>{r.label}</dt>
                <dd className="font-black text-xp-ink">{r.value}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card tone="ai" edge lift className="flex flex-col gap-3.5 p-5.5">
          <h3 className="text-lg font-extrabold text-ink">{g.ranks.title}</h3>
          <ul className="grid grid-cols-3 gap-2">
            {images.ranks.map((r, i) => {
              const locked = i >= g.ranks.unlocked;
              return (
                <li key={r.name} data-rank data-locked={locked || undefined} className={cn('flex flex-col items-center gap-1', locked && 'opacity-45')}>
                  <Img src={r.src} width={56} height={56} alt="" className="h-14 w-14 object-contain" />
                  <span className="text-[11px] font-extrabold text-ink">
                    {r.name}
                    {locked ? <span className="sr-only"> (locked)</span> : null}
                  </span>
                </li>
              );
            })}
            <li data-rank className="flex flex-col items-center justify-center gap-1">
              <span className="inline-flex h-[52px] w-[52px] items-center justify-center rounded-full border-2 border-dashed border-line text-[13px] font-black text-ink-muted">
                {g.ranks.more}
              </span>
              <span className="text-center text-[11px] font-extrabold text-ink-muted">{g.ranks.moreLabel}</span>
            </li>
          </ul>
          <p className="text-[13px] leading-[18px] font-semibold text-ink-muted">{g.ranks.note}</p>
        </Card>

        <Card tone="primary" edge lift className="flex flex-col gap-2.5 p-5.5">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-extrabold text-ink">{g.league.title}</h3>
            <span className="label rounded-full bg-tint px-2 py-1 text-ink-muted">{g.league.sample}</span>
          </div>
          <ol className="flex flex-col gap-1.5">
            {g.league.rows.map((p, i) => {
              const me = 'me' in p && p.me;
              const avatars: readonly ImageData[] = images.avatars;
              const avatar = avatars[p.avatar] ?? images.mascot.avatar;
              return (
                <li
                  key={p.name}
                  data-league-row
                  {...(me ? { 'data-me': true } : {})}
                  className={cn(
                    'flex items-center gap-2 rounded-[14px] border-[1.5px] px-2 py-1.5',
                    me ? 'border-[color-mix(in_srgb,var(--bp-primary-fill)_40%,transparent)] bg-[color-mix(in_srgb,var(--bp-primary-fill)_10%,var(--bp-card))]' : 'border-transparent',
                  )}
                >
                  <span className={cn('w-[18px] text-[13px] font-black', i === 0 ? 'text-xp-ink' : i === 2 ? 'text-streak-ink' : 'text-ink-muted')}>{i + 1}</span>
                  <Img src={avatar.src} width={28} height={28} alt="" className="h-7 w-7 rounded-full object-cover" />
                  <span className="flex-1 text-[13px] font-extrabold text-ink">{p.name}</span>
                  <span className="text-xs font-extrabold text-ink-muted">{p.xp}</span>
                </li>
              );
            })}
          </ol>
          <p className="text-xs leading-4 font-semibold text-ink-muted">{g.league.note}</p>
        </Card>
      </div>
      <GamificationFx />
    </section>
  );
}
