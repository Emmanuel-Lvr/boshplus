'use client';

import { useEffect, useId, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { useDict } from '@/components/providers/LangProvider';
import { cn } from '@/lib/cn';
import { fill } from '@/lib/i18n';

type Network = 'mtn' | 'orange';
type Phase = { kind: 'form' } | { kind: 'sending' } | { kind: 'waiting'; id: string; since: number } | { kind: 'done' } | { kind: 'failed' };

const POLL_MS = 4000;
const NUDGE_MS = 90_000;
const STOP_MS = 5 * 60_000;
const spaced = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const looksLikeCameroonMobile = (v: string) => /^(?:\+?237|00237)?6\d{8}$/.test(v.replace(/[\s.-]/g, ''));

/**
 * Give with MTN MoMo or Orange Money (francs CFA, through pawaPay). The visitor picks an amount and network, types their
 * number and approves the prompt on their phone; the card asks our server every few seconds until pawaPay has the answer.
 */
export function MomoDonation() {
  const { forms, support } = useDict();
  const w = support.momo;
  const id = useId();
  const [preset, setPreset] = useState<number | 'custom'>(w.defaultAmount);
  const [custom, setCustom] = useState('');
  const [network, setNetwork] = useState<Network>('mtn');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [phase, setPhase] = useState<Phase>({ kind: 'form' });
  const [waited, setWaited] = useState(0);

  const amount = preset === 'custom' ? Math.round(Number(custom)) : preset;
  const amountOk = Number.isFinite(amount) && amount >= w.min && amount <= w.max;
  const networkName = network === 'mtn' ? w.mtn : w.orange;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!amountOk) return setError(w.amountRange);
    if (!looksLikeCameroonMobile(phone)) return setError(w.badPhone);
    setError('');
    setPhase({ kind: 'sending' });
    try {
      const res = await fetch('/api/donate/momo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount, phone, provider: network }),
      });
      if (res.status === 429) throw new Error(forms.rateLimited);
      const data = (await res.json().catch(() => null)) as { depositId?: string; error?: string } | null;
      if (data?.error === 'bad_phone') throw new Error(w.badPhone);
      if (!res.ok || !data?.depositId) throw new Error(forms.failed);
      setPhase({ kind: 'waiting', id: data.depositId, since: Date.now() });
    } catch (err) {
      setPhase({ kind: 'form' });
      setError(err instanceof Error ? err.message : forms.failed);
    }
  }

  const waitingId = phase.kind === 'waiting' ? phase.id : null;
  const since = phase.kind === 'waiting' ? phase.since : 0;
  useEffect(() => {
    if (!waitingId) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      if (stopped) return;
      setWaited(Date.now() - since);
      try {
        const res = await fetch(`/api/donate/momo/${waitingId}`, { cache: 'no-store' });
        const data = (await res.json().catch(() => null)) as { status?: string } | null;
        if (stopped) return;
        if (data?.status === 'completed') return setPhase({ kind: 'done' });
        if (data?.status === 'failed') return setPhase({ kind: 'failed' });
      } catch {
        // No signal for a moment: keep waiting.
      }
      if (Date.now() - since < STOP_MS) timer = setTimeout(tick, POLL_MS);
    };
    timer = setTimeout(tick, POLL_MS);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [waitingId, since]);

  if (phase.kind === 'done' || phase.kind === 'failed') {
    const done = phase.kind === 'done';
    return (
      <div role="status" className="flex flex-col gap-3 rounded-[20px] bg-tint p-5">
        <p className="flex items-center gap-2 text-lg font-black text-ink">
          <Icon name={done ? 'favorite' : 'error'} fill={done} size={22} className={done ? 'text-rose-ink' : 'text-ink-muted'} />
          {done ? w.doneTitle : w.failTitle}
        </p>
        <p className="text-[15px] leading-[22px] font-semibold text-ink-muted">{done ? w.doneBody : w.failBody}</p>
        {done ? null : (
          <Button type="button" variant="secondary" size="md" onClick={() => setPhase({ kind: 'form' })}>
            {w.retry}
          </Button>
        )}
      </div>
    );
  }

  if (phase.kind === 'waiting') {
    return (
      <div role="status" className="flex flex-col gap-3 rounded-[20px] bg-tint p-5">
        <p className="flex items-center gap-2 text-lg font-black text-ink">
          <Icon name="phone_iphone" size={22} className="text-primary" />
          {w.approveTitle}
        </p>
        <p className="text-[15px] leading-[22px] font-semibold text-ink-muted">{fill(w.approveBody, { network: networkName })}</p>
        <p className="flex items-center gap-2 text-sm font-extrabold text-ink">
          <Icon name="progress_activity" size={18} className="animate-spin text-primary" />
          {fill(w.waiting, { network: networkName })}
        </p>
        {waited > NUDGE_MS ? (
          <>
            <p className="text-sm font-semibold text-ink-muted">{w.stillWaiting}</p>
            <Button type="button" variant="secondary" size="md" onClick={() => setPhase({ kind: 'form' })}>
              {w.retry}
            </Button>
          </>
        ) : null}
      </div>
    );
  }

  const busy = phase.kind === 'sending';
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-2.5">
        <legend className="label mb-2.5 text-ink-muted">{support.card.amountLegend}</legend>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {[...w.amounts, 'custom' as const].map((a) => {
            const on = preset === a;
            return (
              <button
                key={a}
                type="button"
                aria-pressed={on}
                onClick={() => setPreset(a)}
                className={cn(
                  'h-[52px] rounded-full border-[1.5px] text-[15px] font-black text-ink transition-colors',
                  on ? 'border-xp bg-[color-mix(in_srgb,var(--bp-xp)_30%,var(--bp-card))] shadow-[0_3px_0_var(--bp-xp-edge)]' : 'border-line bg-card shadow-[0_3px_0_var(--bp-line)] hover:bg-tint',
                )}
              >
                {a === 'custom' ? support.card.custom : spaced(a)}
              </button>
            );
          })}
        </div>
        {preset === 'custom' ? (
          <label className="flex flex-col gap-1.5 text-sm font-extrabold text-ink">
            <span className="pt-1">{w.customLabel}</span>
            <span className={cn('flex h-[52px] items-center gap-2 rounded-input border-[1.5px] bg-canvas px-4', amountOk || !custom ? 'border-line' : 'border-rose')}>
              <input
                type="number"
                inputMode="numeric"
                min={w.min}
                max={w.max}
                step={50}
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                className="min-w-0 flex-1 border-0 bg-transparent text-[17px] font-extrabold text-ink outline-none"
              />
              <span className="font-black text-ink-muted">FCFA</span>
            </span>
          </label>
        ) : null}
      </fieldset>

      <fieldset className="flex flex-col gap-2.5">
        <legend className="label mb-2.5 text-ink-muted">{w.network}</legend>
        <div role="radiogroup" className="grid grid-cols-2 gap-2">
          {(['mtn', 'orange'] as const).map((n) => {
            const on = network === n;
            return (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setNetwork(n)}
                className={cn(
                  'flex h-12 items-center justify-center gap-2 rounded-full border-[1.5px] text-[15px] font-extrabold text-ink',
                  on ? 'border-primary bg-tint' : 'border-line bg-card hover:bg-tint',
                )}
              >
                <span aria-hidden className="h-3 w-3 rounded-full" style={{ background: n === 'mtn' ? '#FFCB05' : '#FF7900' }} />
                {n === 'mtn' ? w.mtn : w.orange}
              </button>
            );
          })}
        </div>
      </fieldset>

      <label htmlFor={`${id}-phone`} className="flex flex-col gap-1.5 text-sm font-extrabold text-ink">
        {w.phone}
        <input
          id={`${id}-phone`}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          maxLength={20}
          placeholder={w.phoneHint}
          value={phone}
          onChange={(e) => {
            setPhone(e.target.value);
            if (error) setError('');
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-err`}
          className="h-[52px] rounded-input border-[1.5px] border-line bg-canvas px-4 text-[17px] font-bold text-ink outline-none focus-visible:border-primary"
        />
      </label>

      <div className="flex flex-col gap-2">
        <Button type="submit" variant="premium" size="lg" icon={busy ? 'progress_activity' : 'favorite'} iconFill={!busy} disabled={busy} className={cn('h-[60px] w-full text-lg', busy && '[&_.ms]:animate-spin')}>
          {busy ? w.sending : fill(w.cta, { amount: amountOk ? spaced(amount) : '…' })}
        </Button>
        <p className="text-center text-[13px] leading-[18px] font-bold text-ink-muted">{w.note}</p>
      </div>
      <p id={`${id}-err`} role="alert" className="min-h-5 text-sm font-extrabold text-rose-ink">
        {error ? (
          <span className="inline-flex items-center gap-1.5">
            <Icon name="error" size={18} />
            {error}
          </span>
        ) : null}
      </p>
    </form>
  );
}
