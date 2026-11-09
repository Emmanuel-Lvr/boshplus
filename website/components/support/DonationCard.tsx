'use client';

import { useId, useState, type FormEvent } from 'react';

import { EmailForm } from '@/components/forms/EmailForm';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { useDict } from '@/components/providers/LangProvider';
import { cn } from '@/lib/cn';
import { fill } from '@/lib/i18n';
import { AnimatePresence, m } from '@/lib/motion';

import { MomoDonation } from './MomoDonation';

type Frequency = 'once' | 'monthly';

/**
 * The donation card. Card details are never entered here: when donations are live, "Support BoshPlus" asks
 * /api/donate for a hosted checkout page and sends the visitor there. Until then the button reads
 * "Donations opening soon" and offers the waitlist instead. Nothing pretends to take a payment.
 */
export function DonationCard({ className, headingLevel: H = 'h3' }: { className?: string; headingLevel?: 'h2' | 'h3' }) {
  const { forms, support, ui, lang } = useDict();
  const id = useId();
  const c = support.card;
  const [frequency, setFrequency] = useState<Frequency>('once');
  const [preset, setPreset] = useState<number | 'custom'>(support.defaultAmount);
  const [custom, setCustom] = useState('15');
  const [wall, setWall] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notify, setNotify] = useState(false);
  // Mobile money first when it is open: it is how most students' families pay in Cameroon.
  const [method, setMethod] = useState<'momo' | 'card'>(support.momo.live ? 'momo' : 'card');

  const customNum = Math.round(Number(custom));
  const amount = preset === 'custom' ? customNum : preset;
  const amountOk = Number.isFinite(amount) && amount >= support.min && amount <= support.max;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!support.live) {
      setNotify(true);
      return;
    }
    if (!amountOk) {
      setError(fill(ui.donation.amountRange, { min: `${support.currencySymbol}${support.min}`, max: `${support.currencySymbol}${support.max}` }));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/donate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount, frequency, wall, name: wall ? name : undefined, lang }),
      });
      if (res.status === 503) {
        setNotify(true);
        return;
      }
      if (res.status === 429) throw new Error(forms.rateLimited);
      const data = (await res.json()) as { url?: string };
      if (!res.ok || !data.url) throw new Error(forms.failed);
      window.location.assign(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : forms.failed);
    } finally {
      setBusy(false);
    }
  }

  const label = `${c.cta} · ${support.currencySymbol}${amountOk ? amount : '…'}${frequency === 'monthly' ? ` ${c.ctaMonthly}` : ''}`;

  return (
    <div
      className={cn(
        'relative flex flex-col gap-5 rounded-[28px] border-[1.5px] border-t-[6px] border-line border-t-xp bg-card p-6 shadow-[0_24px_60px_rgba(47,58,133,0.12)] sm:p-7',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <H id={`${id}-title`} className="text-[22px] leading-7 font-black text-ink">
          {c.title}
        </H>
        <span className="inline-flex items-center gap-1 text-xs font-extrabold text-ink-muted">
          <Icon name="lock" size={16} />
          {c.secure}
        </span>
      </div>
      {support.momo.live ? (
        <div role="radiogroup" aria-label={support.momo.methodLegend} className="grid grid-cols-2 gap-1 rounded-full bg-tint p-1">
          {(['momo', 'card'] as const).map((k) => {
            const on = method === k;
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setMethod(k)}
                className={cn('h-11 rounded-full text-[15px] font-extrabold text-ink', on && 'tactile-sm bg-card')}
              >
                {support.momo.method[k]}
              </button>
            );
          })}
        </div>
      ) : null}

      {method === 'momo' ? <MomoDonation /> : null}

      <form onSubmit={submit} aria-labelledby={`${id}-title`} className={method === 'momo' ? 'hidden' : 'flex flex-col gap-5'}>

      <div role="radiogroup" aria-label={ui.donation.howOften} className="grid grid-cols-2 gap-1 rounded-full bg-tint p-1">
        {(['once', 'monthly'] as const).map((f) => {
          const on = frequency === f;
          return (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setFrequency(f)}
              className="relative h-11 rounded-full text-[15px] font-extrabold text-ink"
            >
              {on ? <m.span layoutId={`${id}-freq`} className="tactile-sm absolute inset-0 rounded-full bg-card" transition={{ type: 'spring', stiffness: 500, damping: 36 }} /> : null}
              <span className="relative">{c.frequency[f]}</span>
            </button>
          );
        })}
      </div>

      <fieldset className="flex flex-col gap-2.5">
        <legend className="label mb-2.5 text-ink-muted">{c.amountLegend}</legend>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {[...support.amounts, 'custom' as const].map((a) => {
            const on = preset === a;
            return (
              <m.button
                key={a}
                type="button"
                aria-pressed={on}
                onClick={() => setPreset(a)}
                whileTap={{ y: 3 }}
                className={cn(
                  'relative h-[52px] rounded-full border-[1.5px] text-[17px] font-black text-ink transition-colors',
                  on ? 'border-xp shadow-[0_3px_0_var(--bp-xp-edge)]' : 'border-line bg-card shadow-[0_3px_0_var(--bp-line)] hover:bg-tint',
                )}
              >
                {on ? <m.span layoutId={`${id}-amount`} className="absolute inset-0 rounded-full bg-[color-mix(in_srgb,var(--bp-xp)_30%,var(--bp-card))]" transition={{ type: 'spring', stiffness: 500, damping: 36 }} /> : null}
                <span className="relative">{a === 'custom' ? c.custom : `${support.currencySymbol}${a}`}</span>
              </m.button>
            );
          })}
        </div>
        <AnimatePresence initial={false}>
          {preset === 'custom' ? (
            <m.label
              key="custom"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="flex flex-col gap-1.5 overflow-hidden text-sm font-extrabold text-ink"
            >
              <span className="pt-1">{c.customLabel}</span>
              <span className={cn('flex h-[52px] items-center gap-2 rounded-input border-[1.5px] bg-canvas px-4', amountOk ? 'border-line' : 'border-rose')}>
                <span className="font-black text-ink-muted">{support.currencySymbol}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={support.min}
                  max={support.max}
                  step={1}
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                  aria-invalid={!amountOk}
                  className="min-w-0 flex-1 border-0 bg-transparent text-[17px] font-extrabold text-ink outline-none"
                />
              </span>
            </m.label>
          ) : null}
        </AnimatePresence>
      </fieldset>

      <div className="flex flex-col gap-2">
        <label className="flex cursor-pointer items-start gap-3 text-sm leading-5 font-semibold text-ink">
          <input type="checkbox" checked={wall} onChange={(e) => setWall(e.target.checked)} className="mt-px h-[22px] w-[22px] shrink-0 accent-[#3D5AFE]" />
          <span>
            {c.wall} <span className="text-ink-muted">{c.wallNote}</span>
          </span>
        </label>
        <AnimatePresence initial={false}>
          {wall ? (
            <m.label key="name" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="flex flex-col gap-1.5 overflow-hidden pl-[34px] text-sm font-extrabold text-ink">
              <span className="pt-1">{c.wallName}</span>
              <input
                type="text"
                maxLength={40}
                autoComplete="given-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-12 rounded-input border-[1.5px] border-line bg-canvas px-4 text-base font-bold text-ink outline-none focus-visible:border-primary"
              />
            </m.label>
          ) : null}
        </AnimatePresence>
      </div>

        {notify ? null : (
          <div className="flex flex-col gap-2">
            <Button type="submit" variant="premium" size="lg" icon={support.live ? 'favorite' : 'schedule'} iconFill={support.live} disabled={busy} className="h-[60px] w-full text-lg">
              {support.live ? label : c.soon}
            </Button>
            <p className="text-center text-[13px] leading-[18px] font-bold text-ink-muted">{support.live ? c.hosted : c.soonNote}</p>
          </div>
        )}
        {error ? (
          <p role="alert" className="flex items-center gap-1.5 text-sm font-extrabold text-rose-ink">
            <Icon name="error" size={18} />
            {error}
          </p>
        ) : null}
      </form>

      <AnimatePresence initial={false}>
        {notify ? (
          <m.div key="notify" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col gap-2 rounded-[20px] bg-tint p-4">
            <p className="text-sm leading-5 font-bold text-ink">{c.soonNote}</p>
            <EmailForm kind="donations" buttonLabel={c.soonButton} />
          </m.div>
        ) : null}
      </AnimatePresence>

      <ul className="flex flex-wrap justify-center gap-x-3 gap-y-1 border-t-[1.5px] border-line pt-3">
        {c.trust.map((t) => (
          <li key={t} className="inline-flex items-center gap-1 text-xs font-bold text-ink-muted">
            <Icon name="check" size={16} className="text-mint-ink" />
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}
