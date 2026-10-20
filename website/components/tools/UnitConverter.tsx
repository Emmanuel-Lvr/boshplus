'use client';

import { useId, useState } from 'react';

import { Icon } from '@/components/ui/Icon';
import { cn } from '@/lib/cn';
import { fill } from '@/lib/i18n';

interface Unit {
  id: string;
  name: string;
  symbol: string;
  /** base = value × factor + offset (offset is only non-zero for temperatures). */
  factor: number;
  offset: number;
  note?: string;
}
interface Quantity {
  id: string;
  name: string;
  units: Unit[];
}
export interface ConverterCategory {
  id: string;
  name: string;
  quantities: Quantity[];
}
export interface ConverterWords {
  kind: string;
  quantity: string;
  value: string;
  from: string;
  to: string;
  swap: string;
  result: string;
  how: string;
  invalid: string;
  everyUnit: string;
}

/** 12 significant digits, like the app (src/studytools/math/format.ts), in the page's number format. */
function show(n: number, locale: string) {
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  if (n !== 0 && (abs >= 1e12 || abs < 1e-6)) return n.toExponential(6).replace(/\.?0+e/, 'e');
  return Number(n.toPrecision(12)).toLocaleString(locale, { maximumFractionDigits: 10 });
}

/** "12,5" (French) and "12.5" both work; so do "3e8" and "-40". Empty or junk gives null. */
function parse(text: string): number | null {
  const t = text.trim().replace(/\s/g, '').replace(',', '.');
  if (!t || !/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t)) return null;
  return Number(t);
}

const convert = (v: number, from: Unit, to: Unit) => (v * from.factor + from.offset - to.offset) / to.factor;
const label = (u: Unit) => `${u.name}${u.note ? ` (${u.note})` : ''} · ${u.symbol}`;

/** The unit converter. All the data comes from the app (generated/units.json) through the page, already in its language. */
export function UnitConverter({ categories, words, locale }: { categories: ConverterCategory[]; words: ConverterWords; locale: string }) {
  const id = useId();
  const [catId, setCatId] = useState(categories[0].id);
  const cat = categories.find((c) => c.id === catId)!;
  const [qId, setQId] = useState(cat.quantities[0].id);
  const quantity = cat.quantities.find((q) => q.id === qId) ?? cat.quantities[0];
  const [fromId, setFromId] = useState(quantity.units[0].id);
  const [toId, setToId] = useState(quantity.units[1]?.id ?? quantity.units[0].id);
  const [text, setText] = useState('1');

  const from = quantity.units.find((u) => u.id === fromId) ?? quantity.units[0];
  const to = quantity.units.find((u) => u.id === toId) ?? quantity.units[1] ?? quantity.units[0];
  const value = parse(text);
  const result = value === null ? null : convert(value, from, to);

  // The rule behind it: to = from × a + b.
  const a = from.factor / to.factor;
  const b = (from.offset - to.offset) / to.factor;
  const how =
    Math.abs(b) < 1e-12
      ? `1 ${from.symbol} = ${show(a, locale)} ${to.symbol}`
      : `${to.symbol} = ${from.symbol} × ${show(a, locale)} ${b < 0 ? '−' : '+'} ${show(Math.abs(b), locale)}`;

  function pickCategory(next: string) {
    const c = categories.find((x) => x.id === next)!;
    setCatId(next);
    setQId(c.quantities[0].id);
    setFromId(c.quantities[0].units[0].id);
    setToId(c.quantities[0].units[1]?.id ?? c.quantities[0].units[0].id);
  }
  function pickQuantity(next: string) {
    const q = cat.quantities.find((x) => x.id === next)!;
    setQId(next);
    setFromId(q.units[0].id);
    setToId(q.units[1]?.id ?? q.units[0].id);
  }

  const select = 'h-14 w-full rounded-input border-[1.5px] border-line bg-card px-4 text-base font-bold text-ink focus-visible:border-primary focus-visible:outline-none';
  return (
    <div className="flex flex-col gap-6">
      <div role="group" aria-label={words.kind} className="flex flex-wrap gap-1.5">
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={c.id === catId}
            onClick={() => pickCategory(c.id)}
            className={cn(
              'inline-flex min-h-10 items-center rounded-full border-[1.5px] px-3.5 text-sm font-extrabold',
              c.id === catId ? 'border-primary bg-primary-fill text-white' : 'border-line bg-card text-ink hover:bg-tint',
            )}
          >
            {c.name}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="flex flex-col gap-4 rounded-card border-[1.5px] border-line bg-card p-5 shadow-[0_4px_0_var(--bp-line)] sm:p-7">
          {cat.quantities.length > 1 ? (
            <label className="flex flex-col gap-1.5">
              <span className="label text-ink-muted">{words.quantity}</span>
              <select value={quantity.id} onChange={(e) => pickQuantity(e.target.value)} className={select}>
                {cat.quantities.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="flex flex-col gap-1.5">
            <span className="label text-ink-muted">{words.value}</span>
            <input
              id={`${id}-value`}
              inputMode="decimal"
              autoComplete="off"
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-invalid={value === null}
              aria-describedby={value === null ? `${id}-err` : undefined}
              className={cn(select, 'text-2xl font-black', value === null && 'border-rose')}
            />
          </label>
          {value === null ? (
            <p id={`${id}-err`} className="text-sm font-bold text-rose-ink">
              {words.invalid}
            </p>
          ) : null}
          <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto_1fr]">
            <label className="flex flex-col gap-1.5">
              <span className="label text-ink-muted">{words.from}</span>
              <select value={from.id} onChange={(e) => setFromId(e.target.value)} className={select}>
                {quantity.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {label(u)}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => {
                setFromId(to.id);
                setToId(from.id);
              }}
              aria-label={words.swap}
              title={words.swap}
              className="tactile-sm inline-flex h-14 w-14 items-center justify-center self-end justify-self-center rounded-full border-[1.5px] border-line bg-card text-primary"
            >
              <Icon name="sync_alt" />
            </button>
            <label className="flex flex-col gap-1.5">
              <span className="label text-ink-muted">{words.to}</span>
              <select value={to.id} onChange={(e) => setToId(e.target.value)} className={select}>
                {quantity.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {label(u)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div role="status" aria-live="polite" className="flex flex-col gap-1 rounded-[20px] bg-primary-fill p-5 text-white shadow-[0_4px_0_var(--bp-primary-edge)]">
            <span className="label opacity-80">{words.result}</span>
            <span className="text-[clamp(1.6rem,1.2rem+2vw,2.4rem)] leading-tight font-black break-all">
              {result === null ? '—' : `${show(result, locale)} ${to.symbol}`}
            </span>
            <span className="text-sm font-bold opacity-85">
              {words.how} {how}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <h2 className="text-lg font-extrabold text-ink">{fill(words.everyUnit, { value: value === null ? '—' : show(value, locale), unit: from.symbol })}</h2>
          <ul className="flex flex-col overflow-hidden rounded-card border-[1.5px] border-line bg-card">
            {quantity.units.map((u) => (
              <li key={u.id} className={cn('flex items-baseline justify-between gap-3 border-b-[1.5px] border-line px-4 py-2.5 last:border-b-0', u.id === to.id && 'bg-tint')}>
                <span className="text-sm font-semibold text-ink-muted">{u.name}</span>
                <span className="text-right font-extrabold break-all text-ink">{value === null ? '—' : `${show(convert(value, from, u), locale)} ${u.symbol}`}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
