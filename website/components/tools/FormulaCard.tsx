import { Icon } from '@/components/ui/Icon';
import type { Dict } from '@/content';
import type { Formula } from '@/lib/tools';

import { MathView } from './MathView';

/** One formula: the equation drawn as maths, what each letter means, when it works and a worked example. */
export function FormulaCard({ f, words }: { f: Formula; words: Dict['tools']['formulas'] }) {
  const search = [f.name, f.topic, f.plain, ...(f.keywords ?? []), ...f.variables.map((v) => v.meaning)].join(' ').toLowerCase();
  return (
    <article id={f.id} data-search={search} className="formula-card flex scroll-mt-28 flex-col gap-4 rounded-card border-[1.5px] border-line bg-card p-5 shadow-[0_4px_0_var(--bp-line)] sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-xl font-black text-ink">{f.name}</h3>
        <span className="label text-ink-muted">{f.topic}</span>
      </div>
      <div className="overflow-x-auto rounded-[18px] bg-tint px-4 py-5 text-center font-serif whitespace-pre-wrap text-[22px] leading-relaxed text-ink sm:text-[26px]">
        <MathView nodes={f.equationTree} />
      </div>
      <p className="text-[15px] leading-[22px] font-semibold text-ink">{f.explanation}</p>
      <div className="flex flex-col gap-1.5">
        <span className="label text-ink-muted">{words.where}</span>
        <dl className="grid gap-x-3 gap-y-1 text-[15px] leading-[22px] sm:grid-cols-[auto_1fr]">
          {f.variables.map((v) => (
            <div key={v.symbol} className="contents">
              <dt className="font-serif font-bold text-ink">
                <MathView nodes={v.symbolTree} />
              </dt>
              <dd className="font-semibold text-ink-muted">
                {v.meaning}
                {v.unitTree ? (
                  <>
                    {' '}
                    (<MathView nodes={v.unitTree} />)
                  </>
                ) : null}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      {f.conditions ? (
        <p className="flex items-start gap-2 text-sm leading-5 font-semibold text-ink">
          <Icon name="info" size={20} className="text-primary" />
          <span>
            <b>{words.conditions}</b> {f.conditions}
          </span>
        </p>
      ) : null}
      {f.example ? (
        <details className="group rounded-[18px] border-[1.5px] border-line">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-4 font-extrabold text-ink">
            {words.example}
            <Icon name="add" className="transition-transform group-open:rotate-45" />
          </summary>
          <div className="flex flex-col gap-2 border-t-[1.5px] border-line px-4 py-3 text-[15px] leading-[22px]">
            <p className="font-bold text-ink">{f.example.problem}</p>
            <ol className="list-decimal pl-5 font-semibold text-ink-muted">
              {f.example.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            <p className="font-extrabold text-mint-ink">
              {words.answer} {f.example.answer}
            </p>
          </div>
        </details>
      ) : null}
    </article>
  );
}
