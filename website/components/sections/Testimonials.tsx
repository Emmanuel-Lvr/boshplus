import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { dict } from '@/lib/dict';

export async function Testimonials() {
  const { images, testimonials } = await dict();
  // Placeholder cards are never shown to visitors: the section appears once the quotes are real (content/en.ts).
  if (!testimonials.real) return null;
  return (
    <section id="voices" aria-labelledby="voices-title" className="flex flex-col gap-8 px-4 py-20 sm:px-14 sm:py-24">
      <SectionHeading
        id="voices-title"
        pill={testimonials.pill}
        pillIcon="format_quote"
        tone="ai"
        title={testimonials.headline}
        aside={
          <span className="label inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-dashed border-xp-edge bg-[color-mix(in_srgb,var(--bp-xp)_20%,var(--bp-card))] px-3.5 py-2 text-ink">
            <Icon name="edit_note" size={16} />
            {testimonials.sampleLabel}
          </span>
        }
      />
      <div data-reveal-group className="grid gap-4 md:grid-cols-3">
        {testimonials.items.map((t, i) => (
          <Card key={i} as="figure" tone={t.tone} lift className="m-0 flex flex-col gap-4 p-6">
            <Icon name="format_quote" fill size={36} className="tone-ink" />
            <blockquote className="text-[17px] leading-[26px] font-semibold text-ink-muted">{t.quote}</blockquote>
            <figcaption className="mt-auto flex items-center gap-2.5">
              <Img src={images.avatars[t.avatar].src} width={44} height={44} alt="" className="h-11 w-11 rounded-full object-cover" />
              <span className="flex flex-col">
                <span className="text-[15px] font-extrabold text-ink">{t.name}</span>
                <span className="text-[13px] font-semibold text-ink-muted">{t.role}</span>
              </span>
            </figcaption>
          </Card>
        ))}
      </div>
    </section>
  );
}
