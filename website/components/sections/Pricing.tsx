import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { dict } from '@/lib/dict';

export async function Pricing() {
  const { images, pricing } = await dict();
  const { free, premium } = pricing;
  return (
    <section id="pricing" aria-labelledby="pricing-title" className="flex flex-col gap-10 px-4 py-20 sm:px-14 sm:py-24">
      <SectionHeading id="pricing-title" align="center" pill={pricing.pill} pillIcon="sell" tone="xp" title={pricing.headline} intro={pricing.sub} />
      {/* Phones: the two plans side by side in a row that swipes, Premium peeking in from the right. */}
      <div
        data-reveal-group
        className="no-scrollbar mx-auto grid w-full max-w-[980px] gap-5 max-md:-mx-4 max-md:flex max-md:w-auto max-md:snap-x max-md:snap-mandatory max-md:gap-3 max-md:overflow-x-auto max-md:scroll-px-4 max-md:px-4 max-md:pb-2 md:grid-cols-2"
      >
        <Card as="article" tone="primary" edge lift className="flex flex-col gap-5 p-8 max-md:w-[84%] max-md:shrink-0 max-md:snap-start max-md:p-6" aria-labelledby="plan-free">
          <div className="flex flex-col gap-1.5">
            <h3 id="plan-free" className="label text-primary">
              {free.name}
            </h3>
            <span className="text-4xl leading-none font-black text-ink sm:text-5xl">{free.price}</span>
            <span className="text-sm font-semibold text-ink-muted">{free.note}</span>
          </div>
          <ul className="flex flex-col gap-2.5">
            {free.features.map((f) => (
              <li key={f} className="flex items-start gap-2.5 text-[15px] leading-[22px] font-semibold text-ink">
                <Icon name="check_circle" fill className="text-mint" />
                {f}
              </li>
            ))}
          </ul>
          <Button href={free.cta.href} size="lg" className="mt-auto w-full">
            {free.cta.label}
          </Button>
        </Card>

        <Card
          as="article"
          tone="xp"
          edge
          lift
          plain
          className="flex flex-col gap-5 overflow-hidden border-2 border-xp bg-[color-mix(in_srgb,var(--bp-xp)_12%,var(--bp-card))] p-8 max-md:w-[84%] max-md:shrink-0 max-md:snap-start max-md:p-6"
          aria-labelledby="plan-premium"
        >
          <span data-ollie className="absolute top-3 right-3">
            <Img src={images.mascot.premium.src} width={images.mascot.premium.width} height={images.mascot.premium.height} alt="" sizes="130px" className="float block h-auto w-[84px] sm:w-[130px]" />
          </span>
          {/* Room on the right for Ollie, so a long price never runs under him. */}
          <div className="flex flex-col gap-1.5 pr-[88px] sm:pr-[136px]">
            <h3 id="plan-premium" className="label inline-flex items-center gap-1.5 text-xp-ink">
              <Icon name="workspace_premium" fill size={18} />
              {premium.name}
            </h3>
            <span className={pricing.billingLive ? 'text-4xl leading-none font-black text-ink sm:text-5xl' : 'text-2xl leading-none font-black whitespace-nowrap text-ink sm:text-4xl'}>
              {pricing.billingLive ? premium.price : premium.soonPrice}
            </span>
            {pricing.billingLive ? <span className="text-sm font-semibold text-ink-muted">{premium.note}</span> : null}
          </div>
          <ul className="flex flex-col gap-2.5">
            {premium.features.map((f, i) => (
              <li key={f} className="flex items-start gap-2.5 text-[15px] leading-[22px] font-semibold text-ink">
                <Icon name={i === 0 ? 'check_circle' : 'star'} fill className={i === 0 ? 'text-mint' : 'text-xp-ink'} />
                {f}
              </li>
            ))}
          </ul>
          {!pricing.billingLive ? (
            <p role="note" className="flex items-center gap-2.5 rounded-2xl border-[1.5px] border-dashed border-xp-edge bg-card px-3.5 py-3 text-sm leading-5 font-bold text-ink">
              <Icon name="schedule" className="text-xp-ink" />
              {premium.soon}
            </p>
          ) : null}
          <Button href={premium.cta.href} variant="premium" size="lg" icon="notifications" className="mt-auto w-full">
            {premium.cta.label}
          </Button>
        </Card>
      </div>
    </section>
  );
}
