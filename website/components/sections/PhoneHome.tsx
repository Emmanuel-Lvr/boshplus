import { Img } from '@/components/ui/Img';
import { PhoneFrame } from '@/components/ui/PhoneFrame';
import { Icon } from '@/components/ui/Icon';
import { dict } from '@/lib/dict';
import { cn } from '@/lib/cn';

/**
 * A faithful mock of the app's Home tab as it is now (header, level and exam countdown, the navy "Up next" card with Ollie,
 * Today's Quests with their pictures, the tab bar), drawn in HTML so it stays crisp and themable. The navy card keeps the
 * app's fixed colours in both themes, as the app does.
 */
export async function PhoneHome() {
  const { hero, images } = await dict();
  const p = hero.phone;
  const rank = images.ranks[2];
  return (
    <PhoneFrame label={p.label} screenClassName="gap-2">
      {/* Header: avatar, greeting, streak and the bell. */}
      <div className="flex items-center gap-2">
        <Img src={images.mascot.avatar.src} width={34} height={34} alt="" className="h-[34px] w-[34px] rounded-full border-2 border-primary bg-tint object-cover" />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-[10px] leading-3 font-bold text-ink-muted">{p.greeting}</span>
          <span className="truncate text-[15px] leading-5 font-black text-ink">{p.name}</span>
        </div>
        <span className="inline-flex items-center gap-0.5 rounded-full bg-[color-mix(in_srgb,var(--bp-streak)_16%,var(--bp-card))] px-2 py-1 text-xs font-black text-streak-ink">
          <Icon name="local_fire_department" fill size={15} />
          12
        </span>
        <span className="relative inline-flex h-7 w-7 items-center justify-center rounded-full border-[1.5px] border-line bg-card text-ink">
          <Icon name="notifications" size={16} />
          <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-rose" />
        </span>
      </div>

      {/* Level and the days to the exam. */}
      <div className="flex gap-1.5">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-[12px] border-[1.5px] border-line bg-card px-2 py-1.5 shadow-[0_2px_0_var(--bp-line)]">
          <Img src={rank.src} width={26} height={26} alt="" className="h-[26px] w-[26px] object-contain" />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex items-baseline justify-between gap-1">
              <span className="text-[11px] leading-3 font-black whitespace-nowrap text-ink">{p.level.title}</span>
              <span className="truncate text-[8px] leading-3 font-bold text-ink-muted">{p.level.toGo}</span>
            </div>
            <div className="h-1.5 rounded-full bg-tint">
              <div className="h-full rounded-full bg-primary-fill" style={{ width: `${p.level.progress * 100}%` }} />
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 rounded-[12px] border-[1.5px] border-line bg-card py-1.5 pr-2 pl-1 shadow-[0_2px_0_var(--bp-line)]">
          <Img src="/icons/icon-exam-countdown.webp" width={30} height={30} alt="" className="-my-1 h-[30px] w-[30px] object-contain" />
          <div className="flex flex-col">
            <span className="text-[11px] leading-3 font-black text-ink">{p.exam.days}</span>
            <span className="text-[8px] leading-3 font-extrabold tracking-wide text-ink-muted uppercase">{p.exam.to}</span>
          </div>
        </div>
      </div>

      {/* Up next: the navy card with Ollie and the yellow Start button. */}
      <div className="relative flex flex-col gap-2 overflow-hidden rounded-[16px] bg-[#2f3a85] p-3 text-white shadow-[0_3px_0_#1f2660]">
        <span className="absolute top-2 right-[78px] h-1.5 w-1.5 rotate-45 bg-[#FFD34D] opacity-80" />
        <span className="absolute top-12 right-2 h-1 w-1 rotate-45 bg-white opacity-70" />
        <div className="flex gap-1">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-[8px] leading-[10px] font-extrabold tracking-[0.08em] text-[#B9C2FF] uppercase">{p.next.tag}</span>
            <span className="text-[15px] leading-[18px] font-black">{p.next.title}</span>
            <span className="flex flex-wrap items-center gap-x-2 text-[9px] leading-3 font-bold text-[#D9DDFB]">
              <span className="inline-flex items-center gap-0.5">
                <Icon name="schedule" size={11} />
                {p.next.minutes}
              </span>
              <span>{p.next.today}</span>
            </span>
            <span className="text-[9px] leading-3 font-semibold text-[#D9DDFB]">{p.next.message}</span>
          </div>
          <Img src={images.mascot.wave.src} width={images.mascot.wave.width} height={images.mascot.wave.height} alt="" sizes="70px" className="-mr-1 -mb-1 h-[78px] w-auto self-end object-contain" />
        </div>
        <div className="h-1.5 rounded-full bg-white/20">
          <div className="h-full rounded-full bg-[#FFC93C]" style={{ width: `${p.next.progress * 100}%` }} />
        </div>
        <span className="flex h-8 items-center justify-center gap-1 rounded-[10px] bg-[#FFC93C] text-[12px] font-black text-[#14142B] shadow-[0_3px_0_#E0A800]">
          {p.next.cta}
          <Icon name="arrow_forward" size={14} />
        </span>
      </div>

      {/* Today's Quests, with the quests' own pictures. */}
      <div className="flex flex-col gap-1.5 rounded-[16px] border-[1.5px] border-line bg-card px-2.5 py-2 shadow-[0_2px_0_var(--bp-line)]">
        <div className="flex items-start justify-between gap-1">
          <div className="flex flex-col">
            <span className="text-[12px] leading-4 font-black text-ink">{p.quests.title}</span>
            <span className="text-[8px] leading-3 font-bold text-ink-muted">{p.quests.sub}</span>
          </div>
          <span className="inline-flex items-center gap-0.5 rounded-full bg-[#FFC93C] px-1.5 py-0.5 text-[9px] font-black text-[#14142B]">
            <Icon name="bolt" fill size={10} />
            {p.quests.xp}
          </span>
        </div>
        <div className="flex gap-1">
          {p.quests.items.map((q) => (
            <span key={q.label} className={cn('h-1 flex-1 rounded-full', q.done ? 'bg-mint' : 'bg-tint')} />
          ))}
        </div>
        {p.quests.items.map((q) => (
          <div key={q.label} className="flex items-center gap-1.5">
            <Img src={`/icons/${q.art}.webp`} width={26} height={26} alt="" className="h-[26px] w-[26px] object-contain" />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className={cn('truncate text-[10px] leading-3 font-extrabold', q.done ? 'text-ink-muted' : 'text-ink')}>{q.label}</span>
              {q.progress > 0 ? (
                <div className="h-1 rounded-full bg-tint">
                  <div className="h-full rounded-full bg-primary-fill" style={{ width: `${q.progress * 100}%` }} />
                </div>
              ) : (
                <span className="truncate text-[8px] leading-[10px] font-bold text-ink-muted">{q.detail}</span>
              )}
            </div>
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[8px] font-black tracking-wide uppercase',
                q.done ? 'bg-[color-mix(in_srgb,var(--bp-mint)_18%,var(--bp-card))] text-mint-ink' : 'bg-tint text-primary',
              )}
            >
              {q.chip}
            </span>
          </div>
        ))}
      </div>

      {/* This Week: the goal bar and the days, today lit with its flame. */}
      <div className="flex flex-col gap-1.5 rounded-[16px] border-[1.5px] border-line bg-card px-2.5 py-2 shadow-[0_2px_0_var(--bp-line)]">
        <div className="flex flex-col">
          <span className="text-[12px] leading-4 font-black text-ink">{p.week.title}</span>
          <span className="text-[8px] leading-3 font-bold text-ink-muted">{p.week.sub}</span>
        </div>
        <div className="h-1 rounded-full bg-tint">
          <div className="h-full rounded-full bg-primary-fill" style={{ width: `${p.week.progress * 100}%` }} />
        </div>
        <div className="flex justify-between">
          {p.week.days.map((d, i) => (
            <span key={i} className="flex flex-col items-center gap-0.5">
              <span className={cn('text-[8px] leading-[10px] font-extrabold', i === p.week.today ? 'text-primary' : 'text-ink-muted')}>{d}</span>
              <span
                className={cn(
                  'flex h-[22px] w-[22px] items-center justify-center rounded-full',
                  i === p.week.today ? 'border-[1.5px] border-primary bg-[color-mix(in_srgb,var(--bp-streak)_16%,var(--bp-card))] text-streak' : 'bg-tint',
                )}
              >
                {i === p.week.today ? <Icon name="local_fire_department" fill size={12} /> : null}
              </span>
            </span>
          ))}
        </div>
      </div>

      {/* The tab bar, with labels, Home selected. */}
      <div className="absolute inset-x-2.5 bottom-2.5 flex h-[52px] items-center justify-around rounded-[26px] border-[1.5px] border-line bg-glass px-1 shadow-[0_8px_20px_rgba(47,58,133,0.15)] backdrop-blur-md">
        {(['home', 'school', 'quiz', 'description', 'person'] as const).map((n, i) => (
          <span key={n} className={cn('flex flex-col items-center gap-0 rounded-[18px] px-2 py-1', i === 0 ? 'bg-tint text-primary' : 'text-ink-muted')}>
            <Icon name={n} fill={i === 0} size={17} />
            <span className="text-[8px] leading-[10px] font-extrabold">{p.tabs[i]}</span>
          </span>
        ))}
      </div>
    </PhoneFrame>
  );
}
