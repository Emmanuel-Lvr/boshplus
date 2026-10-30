import type { Dict } from '@/content';

/** Serialises JSON-LD safely for a <script> tag (no "</script>" breakouts). */
export const ldJson = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');

export function appJsonLd({ site, lang }: Pick<Dict, 'site' | 'lang'>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'MobileApplication',
    name: site.name,
    description: site.description,
    url: new URL(lang === 'en' ? '/' : `/${lang}`, site.url).href,
    applicationCategory: 'EducationalApplication',
    operatingSystem: 'iOS, Android',
    inLanguage: ['en', 'fr'],
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD', description: lang === 'fr' ? 'Gratuit pour commencer' : 'Free to start' },
    // No aggregateRating: there are no real ratings yet, and we don't invent them.
  };
}

export function faqJsonLd({ faq, lang }: Pick<Dict, 'faq' | 'lang'>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: lang,
    mainEntity: faq.items.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
}
