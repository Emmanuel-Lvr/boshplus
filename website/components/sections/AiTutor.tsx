import { artFor } from '@/components/ui/FeatureIcon';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { dict } from '@/lib/dict';

import { TutorChat } from './TutorChat';

export async function AiTutor() {
  const { images, tutor } = await dict();
  return (
    <section id="tutor" aria-labelledby="tutor-title" className="px-3 pt-4 pb-8 sm:px-8 sm:pt-14">
      <div
        data-tutor-panel
        className="on-dark relative flex flex-col gap-12 overflow-hidden rounded-[32px] bg-hero p-6 text-white shadow-[0_6px_0_var(--bp-hero-edge)] will-change-transform sm:p-14"
      >
        <div aria-hidden className="absolute -top-40 -right-32 h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(124,77,255,0.55),transparent_65%)]" />
        <div aria-hidden className="absolute -bottom-52 -left-24 h-[460px] w-[460px] rounded-full bg-[radial-gradient(circle,rgba(61,90,254,0.5),transparent_65%)]" />

        <div className="relative flex flex-wrap items-center gap-12">
          <div className="flex min-w-0 flex-[1_1_400px] flex-col items-start gap-5">
            <span data-reveal className="label inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-white/20 bg-white/12 px-3.5 py-2">
              <Icon name="auto_awesome" fill size={16} className="text-xp" />
              {tutor.pill}
            </span>
            <h2 id="tutor-title" data-reveal className="text-headline-lg font-black tracking-tight">
              {tutor.headline}
            </h2>
            <p data-reveal className="max-w-[34em] text-[17px] leading-[26px] font-semibold text-[#D9DDFB]">
              {tutor.body}
            </p>
            <ul data-reveal-group className="flex flex-wrap gap-2">
              {tutor.modes.map((mode) => (
                <li key={mode.label} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-2 text-[13px] font-bold">
                  {artFor(mode.icon) ? <Img src={artFor(mode.icon)!} width={24} height={24} alt="" className="h-6 w-6 shrink-0 object-contain" /> : <Icon name={mode.icon} size={18} className="text-xp" />}
                  {mode.label}
                </li>
              ))}
            </ul>
            <div data-speed="0.15" className="max-sm:hidden">
              <span data-ollie className="block">
              <Img
                src={images.mascot.tutor.src}
                width={images.mascot.tutor.width}
                height={images.mascot.tutor.height}
                alt={images.mascot.tutor.alt}
                sizes="200px"
                className="float mt-2 h-auto w-[170px] drop-shadow-[0_16px_24px_rgba(0,0,0,0.3)] sm:w-[200px]"
              />
              </span>
            </div>
          </div>
          <TutorChat />
        </div>

        <div className="relative flex flex-col gap-4">
          <h3 data-reveal className="text-[22px] leading-7 font-extrabold">
            {tutor.stepsTitle}
          </h3>
          <ol data-reveal-group className="grid gap-4 md:grid-cols-3">
            {tutor.steps.map((s, i) => (
              <li key={s.title} className="flex items-start gap-3.5 rounded-card border-[1.5px] border-white/16 bg-white/8 p-5">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-xp text-lg font-black text-night shadow-[0_3px_0_var(--bp-xp-edge)]">
                  {i + 1}
                </span>
                <div className="flex flex-col gap-1">
                  <span className="text-lg font-extrabold">{s.title}</span>
                  <span className="text-sm leading-5 font-semibold text-[#D9DDFB]">{s.body}</span>
                </div>
              </li>
            ))}
          </ol>
          <p className="text-xs leading-[18px] font-semibold text-[#B9C0F5]">{tutor.disclaimer}</p>
        </div>
      </div>
    </section>
  );
}
