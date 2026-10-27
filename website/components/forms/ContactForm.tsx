'use client';

import { useId, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { useDict } from '@/components/providers/LangProvider';
import { cn } from '@/lib/cn';
import { isEmail } from '@/lib/email';
import { AnimatePresence, m } from '@/lib/motion';

type Errors = Partial<Record<'name' | 'email' | 'message' | 'form', string>>;

/**
 * Contact form: client + server validation, a honeypot, and Ollie when it's sent. `topic` (a school enquiry, say) is put
 * at the start of the message, so it stands out in the inbox.
 */
export function ContactForm({ topic }: { topic?: string } = {}) {
  const { forms, images, ui } = useDict();
  const id = useId();
  const f = forms.contact;
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const next: Errors = {};
    if (!data.name?.trim()) next.name = ui.contact.nameMissing;
    if (!isEmail(data.email ?? '')) next.email = forms.invalidEmail;
    if ((data.message ?? '').trim().length < 10) next.message = f.tooShort;
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const body = topic ? { ...data, message: `[${topic}] ${data.message}`.slice(0, 2000) } : data;
      const res = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (res.status === 429) throw new Error(forms.rateLimited);
      if (!res.ok) throw new Error(forms.failed);
      setDone(true);
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : forms.failed });
    } finally {
      setBusy(false);
    }
  }

  const field = 'w-full rounded-input border-[1.5px] bg-card px-4 text-base font-semibold text-ink outline-none placeholder:text-ink-disabled focus-visible:border-primary';

  return (
    <AnimatePresence mode="wait" initial={false}>
      {done ? (
        <m.div key="done" role="status" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="flex items-center gap-4 rounded-card border-[1.5px] border-line bg-card p-5">
          <Img src={images.mascot.done.src} width={72} height={72} alt="" className="h-[72px] w-[72px] object-contain" />
          <div>
            <p className="text-lg font-black text-ink">{f.successTitle}</p>
            <p className="text-sm font-semibold text-ink-muted">{f.success}</p>
          </div>
        </m.div>
      ) : (
        <m.form key="form" exit={{ opacity: 0 }} onSubmit={submit} noValidate className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {(['name', 'email'] as const).map((k) => (
              <label key={k} className="flex flex-col gap-1.5 text-sm font-extrabold text-ink">
                {k === 'name' ? f.name : forms.emailLabel}
                <input
                  name={k}
                  type={k === 'email' ? 'email' : 'text'}
                  autoComplete={k === 'email' ? 'email' : 'name'}
                  aria-invalid={Boolean(errors[k])}
                  aria-describedby={errors[k] ? `${id}-${k}` : undefined}
                  className={cn(field, 'h-12', errors[k] ? 'border-rose' : 'border-line')}
                />
                {errors[k] ? (
                  <span id={`${id}-${k}`} className="text-[13px] font-extrabold text-rose-ink">
                    {errors[k]}
                  </span>
                ) : null}
              </label>
            ))}
          </div>
          <label className="flex flex-col gap-1.5 text-sm font-extrabold text-ink">
            {f.message}
            <textarea
              name="message"
              rows={5}
              maxLength={2000}
              aria-invalid={Boolean(errors.message)}
              aria-describedby={errors.message ? `${id}-message` : undefined}
              className={cn(field, 'resize-y py-3', errors.message ? 'border-rose' : 'border-line')}
            />
            {errors.message ? (
              <span id={`${id}-message`} className="text-[13px] font-extrabold text-rose-ink">
                {errors.message}
              </span>
            ) : null}
          </label>
          <label className="hp" aria-hidden>
            {forms.honeypotLabel}
            <input type="text" name="company" tabIndex={-1} autoComplete="off" />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" size="lg" disabled={busy} icon={busy ? 'progress_activity' : 'send'} className={cn(busy && '[&_.ms]:animate-spin')}>
              {busy ? f.sending : f.button}
            </Button>
            {errors.form ? (
              <p role="alert" className="flex items-center gap-1.5 text-sm font-extrabold text-rose-ink">
                <Icon name="error" size={18} />
                {errors.form}
              </p>
            ) : null}
          </div>
        </m.form>
      )}
    </AnimatePresence>
  );
}
