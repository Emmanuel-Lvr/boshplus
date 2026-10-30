import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { dict } from '@/lib/dict';
import { statTiles } from '@/lib/server/stats';

import { StatsFx } from './StatsFx';

/** Frosted-glass stats card: lesson counts from the app's courses, plus live numbers from the app once they are worth showing. */
export async function Stats() {
  const { images, stats, subjects } = await dict();
  const { tiles, live } = await statTiles();
  const art = [subjects.items[0], subjects.items[2], subjects.items[3]];
  return (
    <section id="stats" aria-labelledby="stats-title" className="px-3 pt-6 sm:px-8">
      <StatsFx />
      <div className="relative flex min-h-[380px] items-center justify-center overflow-hidden rounded-[32px] bg-gradient-to-br from-primary-fill to-[#7C4DFF] px-4 py-12">
        <div data-speed="0.4" className="absolute top-[10%] left-[6%] w-[110px] -rotate-12 sm:w-[140px]">
          <Img src={art[0].image.src} width={140} height={140} alt="" className="h-auto w-full" />
        </div>
        <div data-speed="0.25" className="absolute top-[6%] right-[8%] w-[100px] rotate-12 sm:w-[130px]">
          <Img src={art[1].image.src} width={130} height={130} alt="" className="h-auto w-full" />
        </div>
        <div data-speed="0.5" className="absolute bottom-[4%] left-[16%] hidden w-[120px] rotate-6 sm:block">
          <Img src={art[2].image.src} width={120} height={120} alt="" className="h-auto w-full" />
        </div>
        <div data-speed="-0.15" className="absolute right-[3%] -bottom-5 w-[160px] sm:w-[220px]">
          <Img src={images.mascot.trophy.src} width={images.mascot.trophy.width} height={images.mascot.trophy.height} alt="" sizes="220px" className="h-auto w-full" />
        </div>

        <div data-reveal className="on-dark relative flex w-full max-w-[900px] flex-col gap-4.5 rounded-[28px] border-[1.5px] border-white/45 bg-white/18 p-7 text-white backdrop-blur-xl backdrop-saturate-150">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="stats-title" className="text-[22px] font-black">
              {stats.title}
            </h2>
            <span className="label inline-flex items-center gap-1.5 rounded-full bg-xp px-3 py-1.5 text-night shadow-[0_3px_0_var(--bp-xp-edge)]">
              <Icon name="check_circle" size={16} />
              {live ? stats.liveLabel : stats.realLabel}
            </span>
          </div>
          <dl className="grid gap-3.5 md:grid-cols-3">
            {tiles.map((s) => (
              <div key={s.label} className="flex flex-col-reverse gap-1 rounded-[20px] bg-white/14 p-4.5">
                <dt className="text-[15px] font-bold text-[#EEF2FF]">{s.label}</dt>
                <dd data-stat-count={s.n} data-suffix={s.suffix || undefined} className="text-5xl leading-none font-black tabular-nums">
                  {s.value}
                </dd>
              </div>
            ))}
          </dl>
          {live ? <p className="text-sm font-semibold text-[#EEF2FF]">{stats.liveNote}</p> : null}
        </div>
      </div>
    </section>
  );
}
