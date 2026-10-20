import type { MetadataRoute } from 'next';

import { blog, site } from '@/content';

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ['', '/support', '/privacy', '/terms'];
  return [
    ...pages.map((p) => ({ url: `${site.url}${p}`, changeFrequency: 'weekly' as const, priority: p === '' ? 1 : 0.6 })),
    ...blog.posts.map((p) => ({ url: `${site.url}/blog/${p.slug}`, changeFrequency: 'monthly' as const, priority: 0.5 })),
  ];
}
