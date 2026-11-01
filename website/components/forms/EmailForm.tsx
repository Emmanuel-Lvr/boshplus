'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { useDict } from '@/components/providers/LangProvider';
import { cn } from '@/lib/cn';
import { confetti } from '@/lib/confetti';
import { isEmail } from '@/lib/email';
import { AnimatePresence, m } from '@/lib/motion';

import { InviteFriends } from './InviteFriends';
import type { SignupKind } from '@/lib/validate';

type Status = 'idle' | 'sending' | 'done' | 'error';

/**
 * One email field + button, used for the waitlist, the newsletter and "tell me when donations open".
 * Validates on the client (same zod rule as the server), has a honeypot, and shows Ollie when it worked: he hops in and
 * does a little happy dance, with a burst of confetti for the waitlist and donations (none of it with reduced motion).
 */
export function EmailForm({
  kind,
  variant = 'inline',
  buttonLabel,
  className,
}: {
  kind: SignupKind;
  variant?: 'inline' | 'onDark';
  buttonLabel?: string;
  className?: string;
}) {
  const { forms, images } = useDict();
  const id = useId();
  const [value, setValue] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState('');
  const onDark = variant === 'onDark';
  const host = useRef<HTMLDivElement>(null);
  const ollie = useRef<HTMLSpanElement>(null);
  const label = buttonLabel ?? (kind === 'newsletter' ? forms.newsletter.button : forms.waitlist.button);
  const sending = kind === 'newsletter' ? forms.newsletter.sending : forms.waitlist.sending;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    if (!isEmail(value)) {
      setError(forms.invalidEmail);
      return;
    }
    setStatus('sending');
    setError('');
    try {
      const res = await fetch(kind === 'newsletter' ? '/api/newsletter' : '/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: value, kind, company: data.get('company') ?? '' }),
      });
      if (res.status === 429) throw new Error(forms.rateLimited);
      if (res.status === 400) throw new Error(forms.invalidEmail);
      if (!res.ok) throw new Error(forms.failed);
      setStatus('done');
    } catch (err) {
      setStatus('error');
      setError(err instanceof Error ? err.message : forms.failed);
    }
  }

  // Joining the waitlist (or the donations list) is the moment to celebrate; confetti bursts from Ollie.
  useEffect(() => {
    if (status !== 'done' || kind === 'newsletter' || !host.current) return;
    const t = setTimeout(() => {
      const h = host.current?.getBoundingClientRect();
      const o = ollie.current?.getBoundingClientRect();
      if (!host.current || !h) return;
      confetti(host.current, { x: o ? o.left - h.left + o.width / 2 : 40, y: o ? o.top - h.top + o.height / 2 : 40, count: 40, power: 1 });
    }, 150);
    return () => clearTimeout(t);
  }, [status, kind]);

  const successTitle = kind === 'newsletter' ? forms.newsletter.success : forms.waitlist.successTitle;
  const successBody = kind === 'newsletter' ? '' : kind === 'donations' ? forms.donations.success : forms.waitlist.success;

  return (
    <div ref={host} className={cn('relative', className)}>
      <AnimatePresence mode="wait" initial={false}>
        {status === 'done' ? (
          <m.div
            key="done"
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 26 }}
            className="flex flex-col gap-3"
          >
            <div
              role="status"
              className={cn(
                'flex items-center gap-3.5 rounded-[22px] border-[1.5px] p-3.5 pr-5',
                onDark ? 'border-white/30 bg-white/15 text-white' : 'border-line bg-card text-ink',
              )}
            >
              <m.span
                ref={ollie}
                initial={{ rotate: -12, scale: 0.6, y: 0 }}
                animate={{ rotate: [-12, 10, -8, 6, 0], scale: [0.6, 1.12, 1, 1.05, 1], y: [0, -10, 0, -5, 0] }}
                transition={{ duration: 0.9, ease: 'easeOut', delay: 0.1 }}
                className="shrink-0"
              >
                <Img src={images.mascot.done.src} width={56} height={56} alt="" className="h-14 w-14 object-contain" />
              </m.span>
              <span className="flex flex-col">
                <span className="text-[17px] font-black">{successTitle}</span>
                {successBody ? <span className={cn('text-sm font-semibold', onDark ? 'text-[#E2DFFF]' : 'text-ink-muted')}>{successBody}</span> : null}
              </span>
            </div>
            {/* Straight after joining is when people share: invite friends (waitlist only). */}
            {kind === 'waitlist' ? <InviteFriends onDark={onDark} /> : null}
          </m.div>
        ) : (
          <m.form key="form" onSubmit={submit} noValidate exit={{ opacity: 0, y: -6 }} className="flex flex-col gap-2">
            <div className="flex flex-wrap gap-2.5">
              <label htmlFor={`${id}-email`} className="sr-only">
                {forms.emailLabel}
              </label>
              <input
                id={`${id}-email`}
                type="email"
                name="email"
                inputMode="email"
                autoComplete="email"
                placeholder={forms.emailPlaceholder}
                value={value}
                onChange={(e) => {
                  setValue(e.target.value);
                  if (error) setError('');
                }}
                aria-invalid={Boolean(error)}
                aria-describedby={`${id}-msg`}
                required
                className={cn(
                  'h-14 min-w-0 flex-[1_1_220px] rounded-full border-2 px-5 text-base font-bold text-night outline-none placeholder:text-[#6E7090]',
                  'focus-visible:outline-3 focus-visible:outline-offset-2',
                  onDark ? 'border-white bg-white focus-visible:outline-xp' : 'border-line bg-card text-ink focus-visible:outline-primary',
                  error && 'border-rose',
                )}
              />
              <label className="hp" aria-hidden>
                {forms.honeypotLabel}
                <input type="text" name="company" tabIndex={-1} autoComplete="off" />
              </label>
              <Button
                type="submit"
                variant={onDark ? 'premium' : 'primary'}
                size="lg"
                disabled={status === 'sending'}
                icon={status === 'sending' ? 'progress_activity' : undefined}
                className={cn(status === 'sending' && '[&_.ms]:animate-spin')}
              >
                {status === 'sending' ? sending : label}
              </Button>
            </div>
            <p id={`${id}-msg`} role="alert" className={cn('min-h-5 text-sm font-extrabold', onDark ? 'text-xp' : 'text-rose-ink')}>
              {error ? (
                <span className="inline-flex items-center gap-1.5">
                  <Icon name="error" size={18} />
                  {error}
                </span>
              ) : null}
            </p>
          </m.form>
        )}
      </AnimatePresence>
    </div>
  );
}
