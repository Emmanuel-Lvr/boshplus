import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { SiteFrame } from '@/components/layout/SiteFrame';
import { AppCta } from '@/components/tools/AppCta';
import { ELEMENT_TINT } from '@/components/tools/elementTints';
import { ToolHeader } from '@/components/tools/ToolHeader';
import { Icon } from '@/components/ui/Icon';
import { currentLang, dict } from '@/lib/dict';
import { fill, HTML_LANG, localize } from '@/lib/i18n';
import { alternatesFor } from '@/lib/seo';
import { elementBySlug, elementSlugs } from '@/lib/tools';

type Params = { params: Promise<{ element: string }> };

// All 118 elements are built ahead of time, in both languages.
export function generateStaticParams() {
  return elementSlugs().map((element) => ({ element }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { element: slug } = await params;
  const lang = await currentLang();
  const { tools } = await dict();
  const found = elementBySlug(lang, slug);
  if (!found) return {};
  const e = found.element;
  return {
    title: `${e.name} (${e.symbol})`,
    description: fill(tools.element.metaDescription, { name: e.name, symbol: e.symbol, number: e.number, mass: e.mass.toLocaleString(HTML_LANG[lang]) }),
    alternates: alternatesFor(lang, `/tools/periodic-table/${slug}`),
  };
}

/** "[Ne] 3s1" → [Ne] 3s¹, drawn with real superscripts. */
function Configuration({ text }: { text: string }) {
  const parts = text.split(/(\d[spdf])(\d+)/g);
  const out: ReactNode[] = [];
  for (let i = 0; i < parts.length; i += 3) {
    out.push(parts[i]);
    if (parts[i + 1]) out.push(parts[i + 1], <sup key={i}>{parts[i + 2]}</sup>);
  }
  return <>{out}</>;
}

export default async function ElementPage({ params }: Params) {
  const { element: slug } = await params;
  const lang = await currentLang();
  const { tools, images } = await dict();
  const found = elementBySlug(lang, slug);
  if (!found) notFound();
  const { element: e, previous, next } = found;
  const t = tools.element;
  const locale = HTML_LANG[lang];
  const tint = ELEMENT_TINT[e.category];
  const num = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: 4 });
  const est = (prop: string) => (e.estimated.includes(prop) ? ` (${t.estimated})` : '');
  const temp = (v: number | null, prop: string) => (v === null ? t.unknown : `${num(v)} °C${est(prop)}`);
  const href = (s: string) => localize(lang, `/tools/periodic-table/${s}`);

  const facts: [string, ReactNode][] = [
    [t.atomicNumber, e.number],
    [e.massKind === 'standard' ? t.atomicMass : t.massNumber, num(e.mass)],
    [t.category, tools.categorySingular[e.category]],
    [t.group, e.group ?? t.noGroup],
    [t.period, e.period],
    [t.block, fill(t.blockValue, { block: e.block })],
    [t.state, `${t.states[e.state] ?? e.state}${est('state')}`],
    [t.density, e.density === null ? t.unknown : `${num(e.density)} ${e.densityUnit}${est('density')}`],
    [t.melting, temp(e.meltingPoint, 'meltingPoint')],
    [t.boiling, temp(e.boilingPoint, 'boilingPoint')],
    [
      t.configuration,
      <>
        <Configuration text={e.electronConfiguration} />
        {est('electronConfiguration')}
      </>,
    ],
    [t.shells, e.shells.join(', ')],
    [t.oxidation, e.oxidationStates.length ? e.oxidationStates.map((o) => (o > 0 ? `+${o}` : `${o}`)).join(', ') + est('oxidationStates') : t.none],
    ...(e.latinName ? ([[t.latin, e.latinName]] as [string, ReactNode][]) : []),
  ];

  return (
    <SiteFrame active="tools">
      <ToolHeader
        crumbs={[
          { label: tools.crumbs.tools, href: localize(lang, '/tools') },
          { label: tools.table.title, href: localize(lang, '/tools/periodic-table') },
        ]}
        pill={tools.categorySingular[e.category]}
        icon="science"
        tone="mint"
        title={e.name}
        intro={e.description}
        art={images.mascot.scientist}
      />
      <section className="grid items-start gap-8 px-4 py-10 sm:px-14 lg:grid-cols-[300px_1fr]">
        <div className="flex flex-col gap-4 lg:sticky lg:top-28">
          <div
            className="flex aspect-square w-full max-w-[300px] flex-col justify-between rounded-[28px] p-6"
            style={{ background: tint.bg, boxShadow: `0 8px 0 ${tint.lip}` }}
          >
            <span className="text-2xl font-black" style={{ color: tint.num }}>
              {e.number}
            </span>
            <span className="text-center text-[96px] leading-none font-black" style={{ color: tint.sym }}>
              {e.symbol}
            </span>
            <span className="flex items-end justify-between gap-2">
              <span className="text-lg font-extrabold" style={{ color: tint.sym }}>
                {e.name}
              </span>
              <span className="text-lg font-extrabold" style={{ color: tint.mass }}>
                {e.massKind === 'mass-number' ? `[${e.mass}]` : num(e.mass)}
              </span>
            </span>
          </div>
          {/* Electron shells: one ring of dots per shell, drawn with CSS. */}
          <div aria-hidden className="flex flex-wrap gap-1.5">
            {e.shells.map((n, i) => (
              <span key={i} className="inline-flex h-9 min-w-9 items-center justify-center rounded-full border-[1.5px] border-line bg-card px-2 text-sm font-black text-ink">
                {n}
              </span>
            ))}
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <dl className="grid overflow-hidden rounded-card border-[1.5px] border-line bg-card sm:grid-cols-2">
            {facts.map(([label, value]) => (
              <div key={label} className="flex flex-col gap-1 border-b-[1.5px] border-line p-4 sm:odd:border-r-[1.5px]">
                <dt className="label text-ink-muted">{label}</dt>
                <dd className="text-lg font-extrabold text-ink">{value}</dd>
              </div>
            ))}
          </dl>
          {e.notes.length ? (
            <ul className="flex flex-col gap-2 rounded-card border-[1.5px] border-line bg-tint p-4">
              {e.notes.map((n) => (
                <li key={n} className="flex items-start gap-2 text-[15px] leading-[22px] font-semibold text-ink">
                  <Icon name="info" className="text-primary" />
                  {n}
                </li>
              ))}
            </ul>
          ) : null}
          <nav aria-label={tools.table.title} className="flex flex-wrap items-center justify-between gap-3 pt-2">
            {previous ? (
              <Link href={href(previous.slug)} rel="prev" className="tactile-sm inline-flex min-h-12 items-center gap-2 rounded-full border-[1.5px] border-line bg-card px-4 font-extrabold text-ink no-underline">
                <Icon name="arrow_back" size={20} />
                <span>
                  <span className="sr-only">{t.previous}: </span>
                  {previous.number} · {previous.name}
                </span>
              </Link>
            ) : (
              <span />
            )}
            <Link href={localize(lang, '/tools/periodic-table')} className="text-sm font-extrabold text-primary no-underline hover:underline">
              {t.backToTable}
            </Link>
            {next ? (
              <Link href={href(next.slug)} rel="next" className="tactile-sm inline-flex min-h-12 items-center gap-2 rounded-full border-[1.5px] border-line bg-card px-4 font-extrabold text-ink no-underline">
                <span>
                  <span className="sr-only">{t.next}: </span>
                  {next.number} · {next.name}
                </span>
                <Icon name="arrow_forward" size={20} />
              </Link>
            ) : (
              <span />
            )}
          </nav>
        </div>
      </section>
      <AppCta />
    </SiteFrame>
  );
}
