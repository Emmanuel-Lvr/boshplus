import type { MetadataRoute } from 'next';

import { en } from '@/content';
import elements from '@/generated/elements.json';
import exams from '@/generated/exams.json';
import formulas from '@/generated/formulas.json';
import readiness from '@/generated/readiness.json';
import { LANGS, localize } from '@/lib/i18n';

/** Every page in both languages, each listing its other-language twin (hreflang). */
export default function sitemap(): MetadataRoute.Sitemap {
  const { site, blog } = en;
  const pages: { path: string; priority: number; changeFrequency: 'weekly' | 'monthly' | 'yearly' }[] = [
    { path: '/', priority: 1, changeFrequency: 'weekly' },
    ...['/support', '/privacy', '/terms', '/about', '/contact', '/help', '/download', '/schools', '/ai-study-tutor'].map((path) => ({ path, priority: 0.6, changeFrequency: 'weekly' as const })),
    { path: '/blog', priority: 0.6, changeFrequency: 'weekly' },
    ...exams.map((e) => ({ path: `/exams/${e.slug}`, priority: 0.7, changeFrequency: 'monthly' as const })),
    ...blog.posts.map((p) => ({ path: `/blog/${p.slug}`, priority: 0.5, changeFrequency: 'monthly' as const })),
    ...['/tools', '/tools/periodic-table', '/tools/unit-converter', '/tools/formulas', '/tools/readiness'].map((path) => ({ path, priority: 0.7, changeFrequency: 'monthly' as const })),
    ...readiness.map((s) => ({ path: `/tools/readiness/${s.slug}`, priority: 0.6, changeFrequency: 'monthly' as const })),
    ...formulas.subjects.map((s) => ({ path: `/tools/formulas/${s.id}`, priority: 0.5, changeFrequency: 'monthly' as const })),
    ...elements.map((e) => ({ path: `/tools/periodic-table/${e.name.toLowerCase()}`, priority: 0.4, changeFrequency: 'yearly' as const })),
  ];
  const url = (path: string) => new URL(path, site.url).href;
  return pages.flatMap(({ path, priority, changeFrequency }) =>
    LANGS.map((lang) => ({
      url: url(localize(lang, path)),
      changeFrequency,
      priority,
      alternates: { languages: Object.fromEntries(LANGS.map((l) => [l, url(localize(l, path))])) },
    })),
  );
}
