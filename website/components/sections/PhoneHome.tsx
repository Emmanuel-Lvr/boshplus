import { Img } from '@/components/ui/Img';
import { PhoneFrame } from '@/components/ui/PhoneFrame';
import { Icon } from '@/components/ui/Icon';
import type { Tone } from '@/content';
import { dict } from '@/lib/dict';
import { cn } from '@/lib/cn';
import { toneVars } from '@/lib/tone';

/** A faithful mock of the app's Home tab, drawn in HTML so it stays crisp and themable. */
export async function PhoneHome() {
  const { hero, images } = await dict();
  const p = hero.phone;
  return (
    <PhoneFrame label={p.label}>
      <div className="flex items-center gap-2">
        <Img src={images.avatars[0].src} width={34} height={34} alt="" className="h-[34px] w-[34px] rounded-full border-2 border-primary object-cover" />
        <div className="flex flex-1 flex-col">
          <span className="text-[10px] font-bold text-ink-muted">{p.greeting}</span>
          <span className="text-[15px] font-black text-ink">{p.title}</span>
        </div>
        <span className="inline-flex items-center gap-0.5 rounded-full bg-[color-mix(in_srgb,var(--bp-streak)_16%,var(--bp-card))] px-2 py-1 text-xs font-black text-streak-ink">
          <Icon name="local_fire_department" fill size={15} />
          12
        </span>
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border-[1.5px] border-line bg-card text-ink">
          <Icon name="notifications" size={16} />
        </span>
      </div>

      <div className="flex items-center gap-2 rounded-[18px] border-[1.5px] border-line bg-card p-2.5">
        <Img src={images.mascot.avatar.src} width={44} height={44} alt="" className="h-11 w-11 object-contain" />
        <div className="flex flex-col gap-1">
          <span className="text-xs leading-[15px] font-extrabold text-ink">{p.tip}</span>
          <span className="label self-start rounded-full bg-ai-tint px-1.5 py-0.5 !text-[9px] text-ai-ink">{p.tipTag}</span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {p.stats.map((s) => (
          <div key={s.label} style={toneVars(s.tone as Tone)} className="tone-tint tone-shadow rounded-[14px] p-2">
            <Icon name={s.icon} fill size={18} className="tone-ink" />
            <div className={cn('font-black text-ink', s.value.length > 4 ? 'text-[15px] leading-[21px]' : 'text-[17px]')}>{s.value}</div>
            <div className="text-[9px] font-bold text-ink-muted">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2 rounded-[18px] border-[1.5px] border-line bg-card px-3 py-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-black text-ink">{p.quests.title}</span>
          <span className="rounded-full bg-[color-mix(in_srgb,var(--bp-mint)_16%,var(--bp-card))] px-2 py-0.5 text-[10px] font-black text-mint-ink">
            {p.quests.count}
          </span>
        </div>
        {p.quests.items.map((q, i) => (
          <div key={q.label} className="flex items-center gap-2">
            <Icon
              name={q.done ? 'check_circle' : 'radio_button_unchecked'}
              fill={q.done}
              size={18}
              className={q.done ? 'text-mint' : 'text-ink-disabled'}
            />
            {q.done ? (
              <span className="flex-1 text-[11px] font-bold text-ink-muted line-through">{q.label}</span>
            ) : (
              <div className="flex flex-1 flex-col gap-1">
                <span className="text-[11px] font-bold text-ink">{q.label}</span>
                <div className="h-1.5 rounded-full bg-tint">
                  <div className={cn('h-full rounded-full', i === 1 ? 'bg-primary-fill' : 'bg-ai')} style={{ width: `${q.progress * 100}%` }} />
                </div>
              </div>
            )}
            {q.meta ? <span className="text-[10px] font-extrabold text-ink-muted">{q.meta}</span> : null}
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-1.5 rounded-[18px] bg-hero p-3 text-white shadow-[0_4px_0_var(--bp-hero-edge)]">
        <span className="label !text-[9px] opacity-80">{p.next.kicker}</span>
        <span className="text-[15px] font-black">{p.next.title}</span>
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold opacity-85">{p.next.meta}</span>
          <span className="rounded-full bg-xp px-3 py-1.5 text-[11px] font-black text-night shadow-[0_3px_0_var(--bp-xp-edge)]">{p.next.cta}</span>
        </div>
      </div>

      <div className="absolute inset-x-3 bottom-3 flex h-14 items-center justify-around rounded-full border-[1.5px] border-line bg-glass px-1.5 shadow-[0_8px_20px_rgba(47,58,133,0.15)] backdrop-blur-md">
        <span className="inline-flex rounded-full bg-primary-fill px-3.5 py-2 text-white">
          <Icon name="home" fill size={20} />
        </span>
        {['school', 'quiz', 'forum', 'person'].map((n) => (
          <Icon key={n} name={n} size={22} className="text-ink-muted" />
        ))}
      </div>
    </PhoneFrame>
  );
}
