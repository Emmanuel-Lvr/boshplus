'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import { EmailForm } from '@/components/forms/EmailForm';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { WhatsAppLogo } from '@/components/ui/WhatsAppLogo';
import type { Dict } from '@/content';
import { cn } from '@/lib/cn';
import { confetti } from '@/lib/confetti';
import { fill } from '@/lib/i18n';
import { READINESS_LENGTH } from '@/lib/readiness-length';
import { saveLastScore, useLastScore } from '@/lib/readiness-memory';

type Words = Dict['tools']['readiness'];
type Segment = { text: string; style?: string };
type Question = { id: string; prompt: string; options: string[]; correct: number; explanation: Segment[]; tip?: string };
type Unit = { id: string; title: string; lessons: string[]; questions: Question[] };

/** One question as asked: its unit, the order its options are shown in, and the answer given (an option index). */
type Asked = { unit: number; q: Question; order: number[]; chosen?: number };

export { READINESS_LENGTH };

function shuffle<T>(list: readonly T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Ten questions spread over the course: the units take turns (in a random order), each giving a random question of its
 * own, so every topic is asked about as evenly as ten questions allow. The options are shuffled too.
 */
function pick(units: Unit[]): Asked[] {
  const pools = shuffle(units.map((u, i) => ({ unit: i, left: shuffle(u.questions) })));
  const asked: Asked[] = [];
  while (asked.length < READINESS_LENGTH && pools.some((p) => p.left.length)) {
    for (const p of pools) {
      const q = p.left.pop();
      if (q && asked.length < READINESS_LENGTH) asked.push({ unit: p.unit, q, order: shuffle(q.options.map((_, i) => i)) });
    }
  }
  return shuffle(asked);
}

const isRight = (a: Asked) => a.chosen === a.q.correct;

/** strong ≥ 80 %, almost ≥ 50 %, otherwise revise. */
const levelOf = (right: number, asked: number) => (right / asked >= 0.8 ? 'strong' : right / asked >= 0.5 ? 'almost' : 'revise');

const LEVEL_TONE: Record<string, string> = {
  strong: 'bg-mint text-white',
  almost: 'bg-xp text-night',
  revise: 'bg-rose text-white',
};

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

/** The score on a ring that fills, with the number counting up (both instant with reduced motion). */
function ScoreRing({ score, total }: { score: number; total: number }) {
  // Only ever shown in the browser (after a check), so window is there; with reduced motion it starts at the score.
  const [still] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [shown, setShown] = useState(still ? score : 0);
  useEffect(() => {
    if (still) return;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 900);
      setShown(score * (1 - Math.pow(1 - t, 3)));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [score, still]);
  const r = 56;
  const length = 2 * Math.PI * r;
  return (
    <div className="relative h-36 w-36 shrink-0" aria-hidden>
      <svg viewBox="0 0 136 136" className="h-full w-full -rotate-90">
        <circle cx="68" cy="68" r={r} fill="none" stroke="var(--bp-line)" strokeWidth="12" />
        <circle cx="68" cy="68" r={r} fill="none" stroke="var(--bp-mint)" strokeWidth="12" strokeLinecap="round" strokeDasharray={length} strokeDashoffset={length * (1 - shown / total)} />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[44px] leading-none font-black text-ink tabular-nums">{Math.round(shown)}</span>
        <span className="text-sm font-bold text-ink-muted">/ {total}</span>
      </span>
    </div>
  );
}

function Explanation({ parts }: { parts: Segment[] }) {
  return (
    <>
      {parts.map((p, i) =>
        p.style === 'bold' ? (
          <strong key={i}>{p.text}</strong>
        ) : p.style === 'code' ? (
          <code key={i} className="rounded bg-tint px-1 font-mono text-[0.95em]">
            {p.text}
          </code>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

/**
 * The GCE readiness check for one subject: an intro, ten questions answered one at a time (each explained right after),
 * then a result with a score, a breakdown by topic, a revision plan from the app's lessons, the mistakes explained, a
 * WhatsApp share, a result card (a picture of the result for WhatsApp status) and the waitlist. The check runs in the
 * browser; only the score goes to the site, to draw the card (`cardUrl`, nothing kept), and a waitlist sign-up.
 */
export function ReadinessCheck({
  slug,
  subject,
  level,
  units,
  words,
  shareUrl,
  cardUrl,
  otherHref,
  art,
}: {
  /** Ollie on the result: one picture per verdict (8+ / 5+ / below 5). */
  art: Record<'ready' | 'onway' | 'build', { src: string; width: number; height: number }>;
  slug: string;
  subject: string;
  level: string;
  units: Unit[];
  words: Words;
  shareUrl: string;
  /** The result card's address, without the score (app/[lang]/tools/readiness/[subject]/card). */
  cardUrl: string;
  otherHref: string;
}) {
  const [asked, setAsked] = useState<Asked[] | null>(null);
  const [current, setCurrent] = useState(0);
  const [hint, setHint] = useState(false);
  const [done, setDone] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  /** Wraps the Next button (Button takes no ref), so focus can move to it once a question is answered. */
  const nextButton = useRef<HTMLDivElement>(null);
  const options = useRef<HTMLDivElement>(null);
  const resultCard = useRef<HTMLDivElement>(null);
  const lastScore = useLastScore(slug);

  /** Bring the check back into view and put keyboard focus on its new heading after a change of step. */
  function refocus() {
    requestAnimationFrame(() => {
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      top.current?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
      heading.current?.focus({ preventScroll: true });
    });
  }

  function start() {
    setAsked(pick(units));
    setCurrent(0);
    setHint(false);
    setDone(false);
    refocus();
  }

  function answer(option: number) {
    if (!asked || asked[current].chosen !== undefined) return;
    setAsked(asked.map((a, i) => (i === current ? { ...a, chosen: option } : a)));
    // A right answer gets a small burst from its button, as in the app.
    const host = options.current;
    const button = host?.querySelector<HTMLElement>(`[data-option="${option}"]`);
    if (option === asked[current].q.correct && host && button) {
      const h = host.getBoundingClientRect();
      const b = button.getBoundingClientRect();
      confetti(host, { x: b.right - h.left - 40, y: b.top - h.top + b.height / 2, count: 18, power: 0.6 });
    }
    requestAnimationFrame(() => nextButton.current?.querySelector('button')?.focus({ preventScroll: true }));
  }

  function next() {
    if (!asked) return;
    if (current + 1 < asked.length) {
      setCurrent(current + 1);
      setHint(false);
    } else {
      setDone(true);
      saveLastScore(slug, { score: asked.filter(isRight).length, total: asked.length });
    }
    refocus();
  }

  // Keyboard: 1–4 (or A–D) answers, Enter goes on (Enter on a focused button already clicks it).
  useEffect(() => {
    if (!asked || done) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      const a = asked[current];
      if (a.chosen === undefined) {
        const k = e.key.toLowerCase();
        const pos = /^[1-6]$/.test(k) ? Number(k) - 1 : LETTERS.map((l) => l.toLowerCase()).indexOf(k);
        if (pos >= 0 && pos < a.order.length) {
          e.preventDefault();
          answer(a.order[pos]);
        }
      } else if (e.key === 'Enter' && !target?.closest('button, a')) {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // A strong result gets a celebration.
  useEffect(() => {
    if (!done || !asked || !resultCard.current) return;
    if (asked.filter(isRight).length / asked.length >= 0.8) confetti(resultCard.current, { y: 90, count: 60, power: 1.2 });
  }, [done, asked]);

  const [card, setCard] = useState<{ file: File; canShare: boolean } | null>(null);
  const result = useMemo(() => {
    if (!asked || !done) return null;
    const score = asked.filter(isRight).length;
    const topics = units
      .map((u, i) => {
        const mine = asked.filter((a) => a.unit === i);
        const right = mine.filter(isRight).length;
        return { unit: u, asked: mine.length, right, level: mine.length ? levelOf(right, mine.length) : null };
      })
      .filter((t) => t.asked > 0);
    const weak = topics.filter((t) => t.level !== 'strong').sort((a, b) => a.right / a.asked - b.right / b.asked);
    const band = words.bands.find((b) => score >= b.min) ?? words.bands[words.bands.length - 1];
    const mood: 'ready' | 'onway' | 'build' = band.min >= 8 ? 'ready' : band.min >= 5 ? 'onway' : 'build';
    return { score, topics, weak, band, mood, mistakes: asked.filter((a) => !isRight(a)) };
  }, [asked, done, units, words.bands]);

  // The result card is fetched as soon as the result shows, so Share opens the share sheet straight from the tap
  // (Safari refuses navigator.share once the tap is a network request old).
  const cardSrc = result && asked ? `${cardUrl}?score=${result.score}&total=${asked.length}` : null;
  useEffect(() => {
    if (!cardSrc) return;
    const ctrl = new AbortController();
    fetch(cardSrc, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((blob) => {
        const file = new File([blob], `boshplus-${slug}-${cardSrc.split('score=')[1].replace('&total=', '-of-')}.png`, { type: 'image/png' });
        setCard({ file, canShare: Boolean(navigator.canShare?.({ files: [file] })) });
      })
      .catch(() => {});
    return () => {
      ctrl.abort();
      setCard(null);
    };
  }, [cardSrc, slug]);

  function saveCard() {
    if (!card) return;
    const href = URL.createObjectURL(card.file);
    const a = Object.assign(document.createElement('a'), { href, download: card.file.name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }

  async function shareCard(text: string) {
    if (!card) return;
    try {
      await navigator.share({ files: [card.file], text });
    } catch {
      // The visitor closed the share sheet.
    }
  }

  const covers = (
    <ul className="flex flex-wrap gap-2" aria-label={words.covers}>
      {units.map((u) => (
        <li key={u.id} className="rounded-full border-[1.5px] border-line bg-card px-3 py-1.5 text-sm font-bold text-ink" lang="en">
          {u.title}
        </li>
      ))}
    </ul>
  );

  /* ---------------------------------------------------------------- intro */
  if (!asked) {
    return (
      <div ref={top} className="scroll-mt-28">
        <Card tone="xp" edge className="flex flex-col gap-6 p-6 sm:p-8">
          <ul className="flex flex-wrap gap-2">
            {[
              ['quiz', fill(words.glance.questions, { n: READINESS_LENGTH })],
              ['schedule', words.glance.time],
              ['menu_book', fill(words.glance.topics, { n: units.length })],
              ['lock_open', words.glance.free],
            ].map(([icon, text]) => (
              <li key={icon} className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-sm font-extrabold text-ink shadow-[0_2px_0_var(--bp-line)]">
                <Icon name={icon} size={18} className="text-xp-ink" />
                {text}
              </li>
            ))}
          </ul>
          {lastScore ? (
            <p className="flex flex-wrap items-center gap-2 rounded-2xl bg-card px-4 py-3 text-[15px] font-bold text-ink">
              <Icon name="history" size={20} className="text-primary" />
              {fill(words.lastScore, lastScore)}
              <span className="text-ink-muted">{words.beatIt}</span>
            </p>
          ) : null}
          <h2 ref={heading} tabIndex={-1} className="text-2xl font-black text-ink outline-none">
            {words.howTitle}
          </h2>
          <ol className="flex flex-col gap-3">
            {words.how.map((line, i) => (
              <li key={line} className="flex items-start gap-3 text-[16px] leading-6 font-semibold text-ink">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-xp text-sm font-black text-night shadow-[0_2px_0_var(--bp-xp-edge)]">{i + 1}</span>
                <span className="pt-1">{line}</span>
              </li>
            ))}
          </ol>
          <div className="flex flex-col gap-2.5">
            <span className="label text-ink-muted">{words.covers}</span>
            {covers}
          </div>
          <Button onClick={start} size="lg" icon="play_arrow" iconFill className="self-start max-sm:w-full">
            {words.start}
          </Button>
        </Card>
      </div>
    );
  }

  /* ---------------------------------------------------------------- result */
  if (result) {
    const shareText = `${fill(words.shareText, { score: result.score, total: asked.length, subject: `${level} ${subject}` })} ${shareUrl}`;
    return (
      <div ref={top} className="flex scroll-mt-28 flex-col gap-6">
        <Card ref={resultCard} tone="primary" edge className="flex flex-wrap items-center gap-6 overflow-hidden p-6 sm:p-8">
          <ScoreRing score={result.score} total={asked.length} />
          {/* Phones: Ollie beside the ring and the words below; wider: ring, words, Ollie. */}
          {/* Ollie reacts to the result (globals.css: .ollie-ready / -onway / -build), then floats; tap him for a wiggle. */}
          <span className={cn('shrink-0 sm:order-last', `ollie-${result.mood}`)}>
            <span data-ollie className="block">
              <Img
                src={art[result.mood].src}
                width={art[result.mood].width}
                height={art[result.mood].height}
                alt=""
                sizes="160px"
                loading="eager"
                className="float block h-auto w-[110px] sm:w-[150px]"
              />
            </span>
          </span>
          <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-2">
            <span className="label text-primary">{words.resultPill}</span>
            <h2 ref={heading} tabIndex={-1} className="text-3xl leading-9 font-black text-ink outline-none">
              {result.band.title}
              <span className="sr-only"> · {fill(words.score, { score: result.score, total: asked.length })}</span>
            </h2>
            <p className="text-[16px] leading-6 font-semibold text-ink-muted">{result.band.body}</p>
            <p className="text-sm font-semibold text-ink-muted">{words.snapshot}</p>
          </div>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="flex flex-col gap-4 p-6">
            <h3 className="text-xl font-black text-ink">{words.byTopic}</h3>
            <ul className="flex flex-col gap-3.5">
              {result.topics.map((t) => (
                <li key={t.unit.id} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[15px] font-extrabold text-ink" lang="en">
                      {t.unit.title}
                    </span>
                    <span className={cn('label shrink-0 rounded-full px-2.5 py-1', LEVEL_TONE[t.level!])}>{words.levelsOfTopic[t.level!]}</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-line">
                      <span className="block h-full rounded-full bg-primary-fill" style={{ width: `${(t.right / t.asked) * 100}%` }} />
                    </span>
                    <span className="w-10 text-right text-sm font-bold text-ink-muted tabular-nums">
                      {t.right}/{t.asked}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          <Card tone="xp" tinted className="flex flex-col gap-4 p-6">
            <h3 className="text-xl font-black text-ink">{words.plan}</h3>
            {result.weak.length ? (
              <>
                <p className="text-[15px] leading-[22px] font-semibold text-ink-muted">{words.planIntro}</p>
                <ol className="flex flex-col gap-3.5">
                  {result.weak.slice(0, 3).map((t, i) => (
                    <li key={t.unit.id} className="flex items-start gap-3">
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-xp text-sm font-black text-night">{i + 1}</span>
                      <div className="flex min-w-0 flex-col gap-1" lang="en">
                        <span className="text-[15px] font-extrabold text-ink">{t.unit.title}</span>
                        <span className="text-sm leading-5 font-semibold text-ink-muted">{t.unit.lessons.slice(0, 4).join(' · ')}</span>
                      </div>
                    </li>
                  ))}
                </ol>
              </>
            ) : (
              <p className="text-[15px] leading-[22px] font-semibold text-ink">{words.planNone}</p>
            )}
          </Card>
        </div>

        {result.mistakes.length ? (
          <Card className="flex flex-col gap-4 p-6">
            <h3 className="text-xl font-black text-ink">{words.review}</h3>
            <ul className="flex flex-col gap-4">
              {result.mistakes.map((a) => (
                <li key={a.q.id} className="flex flex-col gap-1.5 border-t-[1.5px] border-line pt-4 first:border-t-0 first:pt-0">
                  <span className="text-[16px] leading-6 font-extrabold text-ink" lang="en">
                    {a.q.prompt}
                  </span>
                  <span className="text-sm font-semibold text-rose-ink">
                    {words.yourAnswer} <span lang="en">{a.q.options[a.chosen!]}</span>
                  </span>
                  <span className="text-sm font-bold text-mint-ink">
                    {words.rightAnswer} <span lang="en">{a.q.options[a.q.correct]}</span>
                  </span>
                  <p className="text-sm leading-5 font-medium text-ink-muted" lang="en">
                    <Explanation parts={a.q.explanation} />
                  </p>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}

        {cardSrc ? (
          <Card tone="ai" tinted className="flex flex-wrap items-center gap-5 p-5 sm:p-6">
            {/* eslint-disable-next-line @next/next/no-img-element -- drawn on request by the card route, nothing to optimise */}
            <img
              src={cardSrc}
              width={108}
              height={192}
              alt={fill(words.card.alt, { score: result.score, total: asked.length, band: result.band.title })}
              className="h-48 w-27 shrink-0 rounded-xl bg-hero object-cover shadow-soft"
            />
            <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-3">
              <h3 className="text-xl font-black text-ink">{words.card.title}</h3>
              <p className="text-[15px] leading-[22px] font-semibold text-ink-muted">{words.card.body}</p>
              <div className="flex flex-wrap gap-2.5">
                {card?.canShare ? (
                  <Button onClick={() => shareCard(shareText)} icon="ios_share">
                    {words.card.share}
                  </Button>
                ) : null}
                <Button onClick={saveCard} disabled={!card} variant={card?.canShare ? 'secondary' : 'primary'} icon={card ? 'download' : 'progress_activity'} className={cn(!card && '[&_.ms]:animate-spin')}>
                  {card ? words.card.save : words.card.loading}
                </Button>
              </div>
            </div>
          </Card>
        ) : null}

        <div className="flex flex-wrap gap-3">
          <Button onClick={start} icon="replay">
            {words.retake}
          </Button>
          <Button href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} external variant="whatsapp">
            <WhatsAppLogo />
            {words.share}
          </Button>
          <Button href={otherHref} variant="secondary" iconRight="arrow_forward">
            {words.other}
          </Button>
        </div>

        <div className="on-dark flex flex-col gap-4 rounded-[28px] bg-hero p-6 text-white shadow-[0_6px_0_var(--bp-hero-edge)] sm:p-8">
          <h3 className="text-2xl font-black">{words.appTitle}</h3>
          <p className="max-w-[40em] text-[15px] leading-[22px] font-semibold text-[#D9DDFB]">{words.appBody}</p>
          <EmailForm kind="waitlist" variant="onDark" />
        </div>
      </div>
    );
  }

  /* ---------------------------------------------------------------- one question */
  const a = asked[current];
  const answered = a.chosen !== undefined;
  const last = current + 1 === asked.length;
  return (
    <div ref={top} className="scroll-mt-28">
      <Card tone="primary" edge className="flex flex-col gap-5 p-5 sm:p-8">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <span className="label shrink-0 whitespace-nowrap text-primary">{fill(words.question, { n: current + 1, total: asked.length })}</span>
            <button type="button" onClick={start} className="inline-flex min-h-9 items-center gap-1 text-sm font-extrabold text-ink-muted hover:text-ink">
              <Icon name="replay" size={16} />
              {words.restart}
            </button>
          </div>
          {/* One segment per question: green or red once answered, the current one highlighted. */}
          <div
            className="flex gap-1.5"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={asked.length}
            aria-valuenow={current + (answered ? 1 : 0)}
            aria-label={fill(words.question, { n: current + 1, total: asked.length })}
          >
            {asked.map((q, i) => (
              <span
                key={q.q.id}
                className={cn(
                  'h-2.5 flex-1 rounded-full transition-colors duration-300',
                  q.chosen === undefined ? (i === current ? 'bg-primary-fill' : 'bg-line') : isRight(q) ? 'bg-mint' : 'bg-rose',
                )}
              />
            ))}
          </div>
          <span className="label truncate text-ink-muted" lang="en">
            {units[a.unit].title}
          </span>
        </div>

        <h2 ref={heading} tabIndex={-1} className="text-[22px] leading-[30px] font-black text-ink outline-none sm:text-2xl" lang="en">
          {a.q.prompt}
        </h2>

        <div ref={options} role="group" aria-label={words.choices} className="relative flex flex-col gap-2.5" lang="en">
          {a.order.map((option, pos) => {
            const right = option === a.q.correct;
            const mine = option === a.chosen;
            return (
              <button
                key={option}
                type="button"
                data-option={option}
                disabled={answered}
                onClick={() => answer(option)}
                aria-pressed={mine}
                className={cn(
                  'flex min-h-14 items-center gap-3 rounded-2xl border-[1.5px] px-3 py-2.5 text-left text-[16px] leading-6 font-bold transition-colors',
                  !answered && 'border-line bg-card text-ink hover:border-primary hover:bg-tint',
                  answered && right && 'border-mint bg-[color-mix(in_srgb,var(--bp-mint)_16%,var(--bp-card))] text-ink',
                  answered && mine && !right && 'border-rose bg-[color-mix(in_srgb,var(--bp-rose)_14%,var(--bp-card))] text-ink',
                  answered && !right && !mine && 'border-line bg-card text-ink-muted opacity-70',
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-black',
                    answered && right ? 'bg-mint text-white' : answered && mine ? 'bg-rose text-white' : 'bg-tint text-primary',
                  )}
                >
                  {answered && right ? <Icon name="check" size={18} /> : answered && mine ? <Icon name="close" size={18} /> : LETTERS[pos]}
                </span>
                <span className="flex-1">{a.q.options[option]}</span>
              </button>
            );
          })}
        </div>

        {!answered ? <p className="text-xs font-semibold text-ink-muted max-sm:hidden pointer-coarse:hidden">{words.keysHint}</p> : null}

        {!answered && a.q.tip ? (
          hint ? (
            <p className="flex items-start gap-2 rounded-2xl bg-tint px-4 py-3 text-[15px] leading-[22px] font-semibold text-ink">
              <Icon name="lightbulb" fill className="text-xp-ink" />
              <span lang="en">{a.q.tip}</span>
            </p>
          ) : (
            <button type="button" onClick={() => setHint(true)} className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-extrabold text-primary">
              <Icon name="lightbulb" size={18} />
              {words.hint}
            </button>
          )
        ) : null}

        <div aria-live="polite">
          {answered ? (
            <div className={cn('pop-in flex flex-col gap-2 rounded-2xl px-4 py-3.5', isRight(a) ? 'bg-[color-mix(in_srgb,var(--bp-mint)_14%,var(--bp-card))]' : 'bg-[color-mix(in_srgb,var(--bp-rose)_12%,var(--bp-card))]')}>
              <span className={cn('flex items-center gap-2 text-[16px] font-black', isRight(a) ? 'text-mint-ink' : 'text-rose-ink')}>
                {isRight(a) ? words.correct : fill(words.wrong, { answer: a.q.options[a.q.correct] })}
                {isRight(a) ? <span className="rounded-full bg-xp px-2 py-0.5 text-xs font-black text-night">+10 XP</span> : null}
              </span>
              <p className="text-[15px] leading-[22px] font-medium text-ink" lang="en">
                <Explanation parts={a.q.explanation} />
              </p>
            </div>
          ) : null}
        </div>

        {answered ? (
          <div ref={nextButton} className="flex justify-end">
            <Button onClick={next} size="lg" iconRight={last ? 'emoji_events' : 'arrow_forward'} className="max-sm:w-full">
              {last ? words.seeResult : words.next}
            </Button>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
