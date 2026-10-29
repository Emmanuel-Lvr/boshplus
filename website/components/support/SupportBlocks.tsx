import { Card, IconCircle } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { Pill } from '@/components/ui/Pill';
import { dict } from '@/lib/dict';

export async function SupportIntro({ as: H = 'h2', titleId }: { as?: 'h1' | 'h2'; titleId: string }) {
  const { support } = await dict();
  return (
    <div className="flex flex-col gap-5">
      <Pill tone="rose" icon="favorite" className="self-start">
        {support.pill}
      </Pill>
      <H id={titleId} className={H === 'h1' ? 'text-display font-black tracking-[-0.03em] text-ink' : 'text-headline-lg font-black tracking-tight text-ink'}>
        {support.headline}
      </H>
      <p className="max-w-[32em] text-[17px] leading-[26px] font-semibold text-ink-muted sm:text-lg sm:leading-7">{support.body}</p>
    </div>
  );
}

export async function SupportNotes() {
  const { site, support } = await dict();
  const notes = support.goodToKnow.slice(0, 2).concat(support.goodToKnow[4]);
  return (
    <ul className="flex flex-col gap-2 rounded-[20px] border-[1.5px] border-line bg-card px-4.5 py-4">
      {notes.map((n) => (
        <li key={n.strong} className="flex items-start gap-2.5 text-sm leading-5 font-semibold text-ink">
          <Icon name={n.icon} size={20} className="text-primary" />
          <span>
            <b>{n.strong}</b> {n.text}
            {n.icon === 'undo' ? (
              <>
                {' '}
                <a href={`mailto:${site.contact.support}`} className="font-extrabold text-primary">
                  {site.contact.support}
                </a>
              </>
            ) : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** True while any detail of a way to give is still a [placeholder]: such a card must never be shown to visitors. */
export const unfilled = (w: { href?: string; rows?: string[][] }) => [w.href ?? '', ...(w.rows ?? []).flat()].some((t) => /\[[^\]]+\]/.test(t));

export async function OtherWays({ headingLevel: H = 'h3' }: { headingLevel?: 'h2' | 'h3' }) {
  const { support } = await dict();
  // Each card (mobile money, bank transfer, coffee link) appears once its real details are in content/en.ts and fr.ts.
  const ways = support.otherWays.filter((w) => !unfilled(w));
  if (ways.length === 0) return null;
  return (
    <div className="flex flex-col gap-4">
      <H className="text-2xl font-extrabold text-ink sm:text-[32px] sm:leading-10">{support.otherWaysTitle}</H>
      <div data-reveal-group className="grid gap-4 md:grid-cols-3">
        {ways.map((w) => {
          const inner = (
            <>
              <IconCircle tone={w.tone} size={48}>
                <Icon name={w.icon} fill />
              </IconCircle>
              <span className="text-lg font-extrabold text-ink">
                {w.title}
                {w.href ? ' ↗' : ''}
              </span>
              {w.rows ? (
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm leading-5">
                  {w.rows.map(([k, v]) => (
                    <div key={k} className="contents">
                      <dt className="font-extrabold text-ink-muted">{k}</dt>
                      <dd className="font-bold text-ink">{v}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <span className="text-sm leading-5 font-semibold text-ink-muted">{w.body}</span>
              )}
            </>
          );
          return w.href ? (
            <a key={w.title} href={w.href} target="_blank" rel="noopener noreferrer" className="no-underline">
              <Card lift className="flex h-full flex-col gap-3 p-5.5">
                {inner}
              </Card>
            </a>
          ) : (
            <Card key={w.title} lift className="flex flex-col gap-3 p-5.5">
              {inner}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

export async function WhereMoneyGoes({ big }: { big?: boolean }) {
  const { support } = await dict();
  return (
    <div className="flex flex-col gap-4">
      {big ? (
        <div className="flex flex-col gap-3">
          <Pill icon="savings" className="self-start">
            {support.whereTitle}
          </Pill>
          <h2 data-split className="text-headline-lg font-black tracking-tight text-ink">
            {support.whereHeadline}
          </h2>
        </div>
      ) : (
        <h3 className="text-2xl font-extrabold text-ink">{support.whereTitle}</h3>
      )}
      <div data-reveal-group className="grid gap-4 md:grid-cols-3">
        {support.where.map((w) => (
          <Card key={w.n} tone={w.tone} edge className="flex min-h-[200px] flex-col gap-2.5 overflow-hidden p-6.5">
            <IconCircle tone={w.tone} size={48}>
              <Icon name={w.icon} fill />
            </IconCircle>
            <span className="text-xl font-extrabold text-ink">{w.title}</span>
            <span className="max-w-[15.6em] text-[15px] leading-[22px] font-medium text-ink-muted">{w.body}</span>
            <span data-speed="-0.1" aria-hidden className="outline-numeral absolute -right-1 -bottom-12 text-[160px]">
              {w.n}
            </span>
          </Card>
        ))}
      </div>
    </div>
  );
}

/** Only rendered when real, consenting supporters exist (content/en.ts → support.wall). */
export async function SupportersWall() {
  const { support } = await dict();
  if (!support.wall.length) return null;
  return (
    <section aria-labelledby="wall-title" className="flex flex-col gap-5">
      <h2 id="wall-title" className="text-[32px] leading-10 font-extrabold text-ink">
        {support.wallTitle}
      </h2>
      <ul className="flex flex-wrap gap-2.5">
        {support.wall.map((n) => (
          <li key={n} className="inline-flex items-center gap-2 rounded-full bg-tint px-3.5 py-2.5 text-sm font-extrabold text-ink">
            <Icon name="favorite" fill size={18} className="text-rose" />
            {n}
          </li>
        ))}
      </ul>
    </section>
  );
}

export async function SupportArt() {
  const { images } = await dict();
  return (
    <div data-speed="0.15" className="mt-2">
      <Img src={images.mascot.friends.src} width={images.mascot.friends.width} height={images.mascot.friends.height} alt={images.mascot.friends.alt} sizes="240px" className="float h-auto w-[200px] sm:w-[240px]" />
    </div>
  );
}
