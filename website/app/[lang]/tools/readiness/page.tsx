import type { Metadata } from 'next';
import Link from 'next/link';

import { SiteFrame } from '@/components/layout/SiteFrame';
import { AppCta } from '@/components/tools/AppCta';
import { LastScoreBadge } from '@/components/tools/LastScoreBadge';
import { ToolHeader } from '@/components/tools/ToolHeader';
import { Card, IconCircle } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import type { Tone } from '@/content';
import { currentLang, dict } from '@/lib/dict';
import { fill, localize } from '@/lib/i18n';
import { readinessSubjects } from '@/lib/readiness';
import { alternatesFor } from '@/lib/seo';
import { Img } from '@/components/ui/Img';

export async function generateMetadata(): Promise<Metadata> {
  const { tools } = await dict();
  return { title: tools.meta.readiness.title, description: tools.meta.readiness.description, alternates: alternatesFor(await currentLang(), '/tools/readiness') };
}

/** Each subject's colour, as in the app's subject chips. */
const TONES: Record<string, Tone> = { 'ol-cs': 'ai', 'ol-math': 'primary', 'ol-physics': 'teal', 'ol-chem': 'mint', 'al-math': 'primary', 'al-cs': 'ai', 'al-ict': 'teal', 'al-bio': 'mint' };
/** The subject's own picture (the same ones as the app). */
const SUBJECT_ART: Record<string, string | undefined> = { 'ol-cs': '/subjects/subject-computing.webp', 'al-cs': '/subjects/subject-computing.webp', 'ol-math': '/subjects/subject-mathematics.webp', 'al-math': '/subjects/subject-mathematics.webp', 'ol-physics': '/subjects/subject-physics.webp', 'ol-chem': '/subjects/subject-chemistry.webp', 'al-ict': '/subjects/subject-ict.webp', 'al-bio': '/subjects/subject-biology.webp' };
const ICONS: Record<string, string> = { 'ol-cs': 'code', 'ol-math': 'functions', 'ol-physics': 'bolt', 'ol-chem': 'science', 'al-math': 'functions', 'al-cs': 'code', 'al-ict': 'dns', 'al-bio': 'psychology' };

/** /tools/readiness: pick a level and a subject, then take the check. */
export default async function ReadinessPage() {
  const { tools, images, lang } = await dict();
  const w = tools.readiness;
  const subjects = readinessSubjects(lang);
  const levels = [...new Set(subjects.map((s) => s.academicPath))];
  return (
    <SiteFrame active="tools">
      <ToolHeader crumbs={[{ label: tools.crumbs.tools, href: localize(lang, '/tools') }]} pill={tools.pill} icon="fact_check" tone="xp" title={w.title} intro={w.intro} art={images.mascot.readiness}>
        {w.englishOnly ? <p className="self-start rounded-full bg-[color-mix(in_srgb,var(--bp-xp)_24%,var(--bp-card))] px-3 py-1.5 text-sm font-bold text-ink">{w.englishOnly}</p> : null}
      </ToolHeader>
      <div className="flex flex-col gap-10 px-4 py-12 sm:px-14">
        <h2 className="text-[26px] leading-8 font-black text-ink">{w.pick}</h2>
        {levels.map((path) => (
          <section key={path} aria-labelledby={`level-${path}`} className="flex flex-col gap-4">
            <h3 id={`level-${path}`} className="label text-ink-muted">
              {w.levels[path]}
            </h3>
            <div data-reveal-group className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {subjects
                .filter((s) => s.academicPath === path)
                .map((s) => (
                  <Card key={s.slug} as="article" tone={TONES[s.subjectId] ?? 'primary'} edge lift className="group relative flex flex-col gap-3 p-6">
                    {SUBJECT_ART[s.subjectId] ? (
                      <Img src={SUBJECT_ART[s.subjectId]!} width={56} height={56} alt="" className="h-14 w-14 shrink-0 object-contain" />
                    ) : (
                      <IconCircle tone={TONES[s.subjectId] ?? 'primary'}>
                        <Icon name={ICONS[s.subjectId] ?? 'school'} fill />
                      </IconCircle>
                    )}
                    <h4 className="text-xl leading-7 font-black text-ink">
                      {/* The whole card is the link (the ::after covers it). */}
                      <Link href={localize(lang, `/tools/readiness/${s.slug}`)} className="text-ink no-underline after:absolute after:inset-0 after:rounded-card">
                        <span className="sr-only">{s.level} </span>
                        {s.name}
                      </Link>
                    </h4>
                    <p className="text-sm font-semibold text-ink-muted">{fill(w.subjectMeta, { topics: s.units.length, questions: s.questionCount })}</p>
                    <LastScoreBadge slug={s.slug} label={w.lastScore} />
                    <span aria-hidden className="mt-auto inline-flex items-center gap-1 pt-1 text-sm font-extrabold text-primary">
                      {w.start}
                      <Icon name="arrow_forward" size={18} className="transition-transform duration-200 group-hover:translate-x-1" />
                    </span>
                  </Card>
                ))}
            </div>
          </section>
        ))}
      </div>
      <AppCta />
    </SiteFrame>
  );
}
