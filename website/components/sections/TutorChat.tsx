'use client';

import { useRef, useState } from 'react';

import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { useDict } from '@/components/providers/LangProvider';
import { cn } from '@/lib/cn';
import { confetti } from '@/lib/confetti';
import { useLazyGSAP } from '@/lib/gsap-lazy';
import { AnimatePresence, m } from '@/lib/motion';

/**
 * The demo chat. GSAP plays the conversation once it scrolls into view (question → Ollie typing → answer,
 * with the formula typed out by TextPlugin), and also eases the whole dark panel open. Motion handles the
 * quiz chips: a wrong answer shakes, the right one pops and throws confetti.
 */
export function TutorChat() {
  const { images, tutor } = useDict();
  const root = useRef<HTMLDivElement>(null);
  const quizRef = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const q = tutor.demo.quiz;
  const solved = picked === q.correct;

  useLazyGSAP(
    ({ gsap, MQ }) => {
      const mm = gsap.matchMedia();
      mm.add(MQ.motion, () => {
        const panel = root.current?.closest('[data-tutor-panel]');
        if (panel) {
          gsap.fromTo(
            panel,
            { scale: 0.94, borderRadius: 56 },
            { scale: 1, borderRadius: 32, ease: 'none', scrollTrigger: { trigger: panel, start: 'top bottom', end: 'top 35%', scrub: true } },
          );
        }
        const formula = root.current!.querySelector<HTMLElement>('[data-formula]')!;
        const full = formula.textContent ?? '';
        const tl = gsap.timeline({ scrollTrigger: { trigger: root.current, start: 'top 70%', once: true } });
        tl.from('[data-chat="q"]', { scale: 0.6, autoAlpha: 0, transformOrigin: '100% 100%', duration: 0.45, ease: 'back.out(1.8)' })
          .from('[data-chat="typing"]', { autoAlpha: 0, scale: 0.8, transformOrigin: '0% 100%', duration: 0.3 }, '+=0.15')
          .to('[data-chat="typing"]', { autoAlpha: 0, height: 0, marginTop: -14, duration: 0.25 }, '+=0.7')
          .from('[data-chat="a"]', { scale: 0.7, autoAlpha: 0, transformOrigin: '0% 100%', duration: 0.5, ease: 'back.out(1.6)' }, '<')
          .fromTo(formula, { text: '' }, { text: full, duration: 1.3, ease: 'none' })
          .from('[data-chat="tail"]', { autoAlpha: 0, y: 6, duration: 0.3 })
          .from('[data-chat="quiz"]', { y: 30, autoAlpha: 0, duration: 0.6 }, '-=0.1');
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  function pick(i: number) {
    if (solved) return;
    setPicked(i);
    if (i === q.correct && quizRef.current) {
      const btn = quizRef.current.querySelector<HTMLElement>(`[data-option="${i}"]`);
      const host = quizRef.current.getBoundingClientRect();
      const r = btn?.getBoundingClientRect();
      confetti(quizRef.current, { x: r ? r.left - host.left + r.width / 2 : undefined, y: r ? r.top - host.top : undefined, count: 28, power: 0.8 });
    }
  }

  return (
    <div ref={root} role="group" aria-label={tutor.demo.label} className="flex min-w-0 flex-[1_1_460px] flex-col gap-3.5 rounded-[28px] border-[1.5px] border-white/16 bg-white/8 p-5 backdrop-blur-md">
      <div className="flex items-center gap-2.5 border-b-[1.5px] border-white/12 pb-3">
        <Img src={images.mascot.tutorAvatar.src} width={40} height={40} alt="" className="h-10 w-10 rounded-full bg-white" />
        <div className="flex flex-1 flex-col">
          <span className="text-[15px] font-black">{tutor.demo.name}</span>
          <span className="text-xs font-bold text-[#B9C0F5]">{tutor.demo.subtitle}</span>
        </div>
        <span className="label rounded-full bg-xp px-2.5 py-1 text-night">{tutor.demo.tag}</span>
      </div>

      <div data-chat="q" className="max-w-[80%] self-end rounded-[20px_20px_6px_20px] bg-primary-fill px-4 py-3 text-[15px] font-bold text-white shadow-[0_3px_0_var(--bp-primary-edge)]">
        {tutor.demo.question}
      </div>
      <div data-chat="typing" aria-hidden className="inline-flex gap-1 self-start rounded-full bg-white/14 px-3.5 py-3">
        {[0, 1, 2].map((i) => (
          <span key={i} className="typing-dot h-[7px] w-[7px] rounded-full bg-white" style={{ animationDelay: `${i * 0.15}s` }} />
        ))}
      </div>
      <div data-chat="a" className="flex max-w-[88%] flex-col gap-1.5 self-start rounded-[20px_20px_20px_6px] bg-white px-4 py-3.5 text-[15px] leading-[22px] font-semibold text-night">
        <span>{tutor.demo.answerLead}</span>
        <span className="self-start rounded-[10px] bg-[#EEF2FF] px-2.5 py-1.5 font-mono text-[15px] font-extrabold text-[#2741D9] sm:text-[17px]">
          <span data-formula>{tutor.demo.formula}</span>
        </span>
        <span data-chat="tail" className="text-[13px] text-[#55586E]">
          {tutor.demo.answerTail}
        </span>
      </div>

      <div ref={quizRef} data-chat="quiz" className="relative flex flex-col gap-3 rounded-[22px] bg-white p-4 text-night shadow-[0_4px_0_var(--bp-hero-edge)]">
        <div className="flex items-center justify-between gap-2">
          <span className="label text-[#5E25E1]">{q.kicker}</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF6DC] px-2.5 py-1 text-xs font-black whitespace-nowrap shadow-[0_2px_0_#DDA312]">
            <Icon name="bolt" fill size={15} className="text-[#8A6A1A]" />
            {q.xp}
          </span>
        </div>
        <p className="text-[17px] leading-6 font-extrabold">{q.prompt}</p>
        <div className="grid grid-cols-2 gap-2.5">
          {q.options.map((o, i) => {
            const isPicked = picked === i;
            const right = solved && i === q.correct;
            const wrong = isPicked && i !== q.correct;
            return (
              <m.button
                key={o}
                type="button"
                data-option={i}
                aria-pressed={isPicked}
                disabled={solved && !right}
                onClick={() => pick(i)}
                animate={wrong ? { x: [0, -9, 9, -6, 6, 0] } : right ? { scale: [1, 1.08, 1] } : { x: 0, scale: 1 }}
                transition={{ duration: wrong ? 0.45 : 0.4 }}
                whileTap={{ y: 3 }}
                className={cn(
                  'flex min-h-[52px] items-center justify-between gap-2 rounded-full border-[1.5px] px-4 text-base font-extrabold transition-colors',
                  right && 'border-[#22C55E] bg-[#22C55E] text-night shadow-[0_4px_0_#16A34A]',
                  wrong && 'border-[#FF4D6D] bg-[#FF4D6D] text-night shadow-[0_4px_0_#D92546]',
                  !right && !wrong && 'border-[#E4E7F2] bg-white text-night shadow-[0_4px_0_#E4E7F2] hover:bg-[#EEF2FF] disabled:opacity-60',
                )}
              >
                {o}
                {right ? <Icon name="check_circle" fill size={20} /> : wrong ? <Icon name="cancel" fill size={20} /> : null}
              </m.button>
            );
          })}
        </div>
        <div role="status" aria-live="polite" className="flex min-h-11 items-center gap-2.5">
          <AnimatePresence mode="wait" initial={false}>
            <m.span
              key={picked === null ? 'idle' : solved ? 'right' : 'wrong'}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="flex flex-1 items-center gap-2.5"
            >
              <Img
                src={picked === null ? images.mascot.hint.src : solved ? images.mascot.celebrate.src : images.mascot.thinking.src}
                width={44}
                height={44}
                alt=""
                className="h-11 w-11 object-contain"
              />
              <span className={cn('flex-1 text-sm leading-5 font-bold', picked === null ? 'text-[#55586E]' : solved ? 'text-[#15703F]' : 'text-[#B5203D]')}>
                {picked === null ? q.idle : solved ? q.right : q.wrong}
              </span>
            </m.span>
          </AnimatePresence>
          {picked !== null ? (
            <button type="button" onClick={() => setPicked(null)} className="rounded-full px-2 py-2 text-sm font-extrabold text-[#2741D9] underline-offset-2 hover:underline">
              {q.retry}
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-2.5 text-[13px] font-bold text-[#B9C0F5]">
        <span className="inline-flex gap-1 rounded-full bg-white/12 px-3 py-2" aria-hidden>
          {[0, 1, 2].map((i) => (
            <span key={i} className="typing-dot h-[7px] w-[7px] rounded-full bg-white" style={{ animationDelay: `${i * 0.15}s` }} />
          ))}
        </span>
        {tutor.demo.typing}
      </div>
    </div>
  );
}
