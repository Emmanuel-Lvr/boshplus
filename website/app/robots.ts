import type { MetadataRoute } from 'next';

import { en } from '@/content';

export default function robots(): MetadataRoute.Robots {
  const { site } = en;
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/support/thanks', '/fr/support/thanks'] },
    sitemap: `${site.url}/sitemap.xml`,
  };
}
