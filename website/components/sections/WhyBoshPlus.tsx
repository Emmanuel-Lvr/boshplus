import Link from 'next/link';

import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { dict } from '@/lib/dict';
import { FeatureIcon } from '@/components/ui/FeatureIcon';

export async function WhyBoshPlus() {
  const { images, why } = await dict();
  return (
    <section id="why" aria-labelledby="why-title" className="flex flex-col gap-10 px-4 py-20 sm:px-14 sm:pb-24">
      <SectionHeading
        id="why-title"
        pill={why.pill}
        pillIcon="favorite"
        tone="mint"
        title={why.headline}
        aside={
          <div data-speed="0.2" className="max-sm:hidden">
            <span data-ollie className="block">
              <Img src={images.mascot.reading.src} width={images.mascot.reading.width} height={images.mascot.reading.height} alt={images.mascot.reading.alt} sizes="150px" className="float h-auto w-[130px] sm:w-[150px]" />
            </span>
          </div>
        }
      />
      <div data-reveal-group className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {why.items.map((w) => (
          <Card key={w.title} tone={w.tone} lift className="flex flex-col gap-3 p-4 sm:p-6">
            <FeatureIcon icon={w.icon} title={w.title} tone={w.tone} />
            <h3 className="text-base leading-5 font-extrabold text-ink sm:text-lg sm:leading-6">{w.title}</h3>
            <p className="text-[13px] leading-[19px] font-medium text-ink-muted sm:text-[15px] sm:leading-[22px]">{w.body}</p>
          </Card>
        ))}
      </div>
      <div data-reveal className="flex flex-wrap items-center gap-6 rounded-card border-[1.5px] border-line bg-tint px-7 py-6">
        <div className="flex flex-[1_1_220px] items-center gap-3.5">
          <span data-ollie className="-my-3 shrink-0">
            <Img src={images.mascot.parents.src} width={images.mascot.parents.width} height={images.mascot.parents.height} alt="" sizes="96px" className="block h-auto w-20 sm:w-24" />
          </span>
          <h3 className="text-[22px] leading-7 font-black text-ink">{why.parents.title}</h3>
        </div>
        <ul className="flex flex-[3_1_560px] flex-wrap gap-2.5">
          {why.parents.points.map((p) => (
            <li key={p.label} className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-line bg-card px-3.5 py-2.5 text-sm font-bold text-ink">
              <Icon name={p.icon} size={20} className="text-mint-ink" />
              {p.label}
            </li>
          ))}
          <li>
            <Link href={why.parents.link.href} className="inline-flex min-h-11 items-center gap-1 px-1.5 text-sm font-extrabold text-primary no-underline hover:underline">
              {why.parents.link.label}
              <Icon name="arrow_forward" size={18} />
            </Link>
          </li>
        </ul>
      </div>
    </section>
  );
}
