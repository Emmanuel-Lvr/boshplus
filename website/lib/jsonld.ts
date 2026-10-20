import { faq, site } from '@/content';

/** Serialises JSON-LD safely for a <script> tag (no "</script>" breakouts). */
export const ldJson = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');

export function appJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'MobileApplication',
    name: site.name,
    description: site.description,
    url: site.url,
    applicationCategory: 'EducationalApplication',
    operatingSystem: 'iOS, Android',
    inLanguage: ['en', 'fr'],
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD', description: 'Free to start' },
    // No aggregateRating: there are no real ratings yet, and we don't invent them.
  };
}

export function faqJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.items.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
}
