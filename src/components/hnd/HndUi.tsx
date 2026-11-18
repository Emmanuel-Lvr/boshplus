import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { getSubjectsForAcademicPath } from '@/academic';
import { HND_SWE_SPECIALTY } from '@/academic/subjects';
import { SUBJECT_ART, subjectArt } from '@/academic/subject-art';
import { Btn, Col, Foot, Ico, KCard, KPill, LinkBtn, Ms, Row, T, kp, type Tone } from '@/components/kit';
import { MascotImage } from '@/components/ollie/MascotImage';
import { Text } from '@/components/ui/Text';
import type { HndQuestion, PaperSummary } from '@/hnd/api';
import { useT, type Translate } from '@/i18n';
import { plainMaths } from '@/lib/maths-text';

/**
 * Building blocks of the HND past-papers screens and the paper library (boards "HND Papers", "HND Paper" and "Past Papers"):
 * a paper card, a question with its tick box, the bar of chosen questions, and the loading and empty states.
 */

const SWE_SUBJECTS = getSubjectsForAcademicPath('HND', HND_SWE_SPECIALTY);
const ALL_SUBJECTS = (['GCE_OL', 'GCE_AL', 'HND', 'BTS'] as const).flatMap((p) => getSubjectsForAcademicPath(p));
const norm = (s: string | null | undefined) => (s ?? '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();

const TILE: Record<string, Tone> = { compsci: 'cyan', math: 'violet', physics: 'violet', english: 'orange', economics: 'gold' };

/** The icon and tone of a paper's subject (falls back to a document icon for subjects outside the SWE list). */
export function subjectLook(subject: string | null): { icon: string; tone: Tone } {
  const s = SWE_SUBJECTS.find((x) => norm(x.name) === norm(subject));
  if (norm(subject) === 'engineering mathematics') return { icon: 'functions', tone: 'violet' };
  return { icon: s?.icon ?? 'description', tone: TILE[s?.key ?? 'compsci'] ?? 'cyan' };
}

/** The picture of the subject with this name (a paper that carries only a subject name, not its id), if it has one. */
/** Other spellings found on the papers themselves (a singular, a typo, a short name) and the picture each one means. */
const NAME_ALIASES: Record<string, keyof typeof SUBJECT_ART> = {
  'engineering mathematics': 'engineering',
  'information system': 'information-systems',
  'cass study': 'case-study',
  english: 'english',
};

export function artForSubjectName(subject: string | null | undefined) {
  const alias = NAME_ALIASES[norm(subject)];
  if (alias) return SUBJECT_ART[alias];
  const match = SWE_SUBJECTS.find((x) => norm(x.name) === norm(subject)) ?? ALL_SUBJECTS.find((x) => norm(x.name) === norm(subject));
  return match ? subjectArt(match.id) : undefined;
}

export function SubjectTile({ subject, size = 48 }: { subject: string | null; size?: number }) {
  const look = subjectLook(subject);
  // The subject's own picture when it has one (the same pictures as Learn and Papers), else its icon on a coloured tile.
  const art = artForSubjectName(subject);
  if (art) return <Image source={art} contentFit="contain" style={{ width: size, height: size }} accessibilityIgnoresInvertColors />;
  return <Ico tone={look.tone} icon={look.icon} iconFill={false} />;
}

/* ------------------------------------------------------------------------------------------------ paper card */

const hours = (p: Pick<PaperSummary, 'duration' | 'durationMinutes'>, t: Translate) => {
  if (p.durationMinutes) {
    const h = Math.floor(p.durationMinutes / 60);
    const m = p.durationMinutes % 60;
    return h ? `${h > 1 ? t('hnd.hours', { n: h }) : t('hnd.hourOne')}${m ? ` ${m} min` : ''}` : `${m} min`;
  }
  return p.duration;
};

/** A line of small facts ("10 questions · 2 hours"), dots between them. */
export function MetaRow({ items }: { items: (string | null | undefined)[] }) {
  const shown = items.filter(Boolean) as string[];
  return (
    <T k="sm" color={kp().sub}>
      {shown.join(' · ')}
    </T>
  );
}

/** One typed HND paper (board "HND Papers"): its subject, year, and how big it is. */
export function PaperCard({ paper, onPress, badge, picked }: { paper: PaperSummary; onPress: () => void; /** Shown above the paper (the Exam Centre's source badge). */ badge?: ReactNode; /** How many of its questions are chosen. */ picked?: number }) {
  const t = useT();
  const p = kp();
  const subject = paper.subject ?? t('hnd.paper');
  return (
    <KCard onPress={onPress} accessibilityLabel={t('hnd.cardA11y', { year: paper.year ?? '', subject, n: paper.questionCount })} style={{ gap: 10 }}>
      {badge}
      <Row gap={12}>
        <SubjectTile subject={paper.subject} />
        <Col f1>
          <T w="800" numberOfLines={2}>
            HND {paper.year ?? ''} · {subject}
          </T>
          <T k="sm" color={p.sub}>
            {paper.paperNumber ? t('library.paperN', { n: paper.paperNumber }) : t('hnd.paper')}
          </T>
        </Col>
        {picked ? <KPill tone="mint" icon="check" label={`${picked}`} /> : <Ms name="chevron_right" color={p.mute} />}
      </Row>
      <Row gap={6} wrap>
        {hours(paper, t) ? <KPill label={hours(paper, t) as string} upper /> : null}
        <KPill label={t('hnd.questionCount', { n: paper.questionCount })} upper />
      </Row>
    </KCard>
  );
}

/* ------------------------------------------------------------------------------------------------ questions */

type Part = HndQuestion['parts'][number];

/** Marks as printed, with the odd LaTeX the reader left in them made readable ("3 \\times 1" -> "3 × 1"). */
const marksText = (t: string) => plainMaths(t.includes('\\') && !t.includes('$') ? `$${t}$` : t).replace(/\$/g, '');

/** A marks line too long to sit beside the question ("(One (01) Mark for Each Correct Answer)") goes under it instead. */
const longMarks = (part: Part) => (part.marksText?.length ?? 0) > 18;

function Marks({ part, small }: { part: Part; small?: boolean }) {
  const t = useT();
  const text = (part.marksText ? marksText(part.marksText) : null) ?? (part.marks != null ? (part.marks === 1 ? t('hnd.markOne', { n: 1 }) : t('hnd.marks', { n: part.marks })) : null);
  if (!text) return null;
  return (
    <Text variant={small ? 'body-md' : 'headline-sm'} weight="700" className="shrink-0 text-on-surface" style={small ? undefined : { fontSize: 15 }}>
      {text.startsWith('(') ? text : `(${text})`}
    </Text>
  );
}

function Body({ part }: { part: Part }) {
  const t = useT();
  return (
    <>
      {part.options.length ? (
        <View className="mt-space-sm gap-2 pl-2">
          {part.options.map((o, i) => (
            <View key={i} className="flex-row items-start gap-2">
              <View className="h-6 w-6 items-center justify-center rounded-md bg-surface-container">
                <Text variant="label-sm" weight="700" className="text-on-surface-variant">
                  {o.label || '•'}
                </Text>
              </View>
              <Text variant="body-md" className="min-w-0 flex-1 pt-0.5 text-on-surface">
                {plainMaths(o.text)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {part.tables.map((t, ti) => (
        <View key={ti} className="mt-space-sm overflow-hidden rounded-lg border border-outline-variant">
          {t.rows.map((row, ri) => (
            <View key={ri} className={`flex-row ${ri === 0 ? 'bg-surface-container' : ''}`}>
              {row.map((cell, ci) => (
                <Text key={ci} variant="body-sm" weight={ri === 0 ? '700' : '400'} className="flex-1 border-r border-outline-variant px-1.5 py-1 text-on-surface">
                  {plainMaths(cell)}
                </Text>
              ))}
            </View>
          ))}
        </View>
      ))}
      {part.figureImages.map((f, i) => (
        <View key={i} className="mt-space-sm rounded-xl bg-surface-container-low p-space-sm">
          {f.caption ? (
            <Text variant="label-md" weight="700" className="mb-1 text-on-surface">
              {f.caption}
            </Text>
          ) : null}
          <Image source={{ uri: f.url }} contentFit="contain" style={{ width: '100%', height: 150, backgroundColor: '#fff', borderRadius: 8 }} accessibilityLabel={f.caption ?? t('hnd.figureA11y')} />
        </View>
      ))}
      {part.figures > part.figureImages.length ? (
        <Text variant="body-sm" className="mt-1 italic text-on-surface-variant">
          {part.figures - part.figureImages.length === 1 ? t('hnd.figureOne') : t('hnd.figures', { n: part.figures - part.figureImages.length })}
        </Text>
      ) : null}
      {part.parts.length ? (
        <View className="mt-space-md gap-space-md pl-3">
          <View className="absolute bottom-1 left-0 top-1 w-1 rounded-full bg-tertiary-container" style={{ opacity: 0.3 }} />
          {part.parts.map((p) => (
            <View key={p.id}>
              <View className="flex-row items-start justify-between gap-space-xs">
                <Text variant="body-md" className="min-w-0 flex-1 text-on-surface">
                  <Text variant="body-md" weight="800" className="text-tertiary">
                    {p.label}{' '}
                  </Text>
                  {plainMaths(p.text)}
                </Text>
                {longMarks(p) ? null : <Marks part={p} small />}
              </View>
              {longMarks(p) ? (
                <Text variant="body-sm" weight="700" className="mt-0.5 text-on-surface-variant">
                  {marksText(p.marksText ?? '')}
                </Text>
              ) : null}
              <Body part={p} />
            </View>
          ))}
        </View>
      ) : null}
    </>
  );
}

/** A question as a card with its tick box (board "HND Paper"). `source` adds where it comes from (search results). */
export function QuestionCard({ q, checked, onToggle, source }: { q: HndQuestion; checked: boolean; onToggle: () => void; source?: string }) {
  const t = useT();
  const p = kp();
  return (
    <KCard sel={checked} style={{ gap: 0 }}>
      <Row gap={12} top>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} accessibilityLabel={t('hnd.choose', { n: q.number })} onPress={onToggle} hitSlop={10} style={{ minHeight: 44, minWidth: 32, paddingTop: 2 }}>
          <View style={{ width: 28, height: 28, borderRadius: 9, borderWidth: 2, borderColor: checked ? '#3d5afe' : p.field, backgroundColor: checked ? '#3d5afe' : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
            {checked ? <Ms name="check" size={18} color="#ffffff" /> : null}
          </View>
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          {source ? (
            <T k="tag" color={p.primary} numberOfLines={1} style={{ marginBottom: 4 }}>
              {source}
            </T>
          ) : null}
          <View className="flex-row items-start justify-between gap-space-xs">
            <Text variant="body-lg" weight="700" className="min-w-0 flex-1 text-on-surface">
              {q.label ? `${q.label.replace(/[.)]$/, '')}. ` : ''}
              {plainMaths(q.text)}
            </Text>
            {longMarks(q) ? null : <Marks part={q} />}
          </View>
          {longMarks(q) ? (
            <Text variant="body-sm" weight="700" className="mt-1 text-on-surface-variant">
              {marksText(q.marksText ?? '')}
            </Text>
          ) : null}
          <Body part={q} />
        </View>
      </Row>
    </KCard>
  );
}

/* ------------------------------------------------------------------------------------------------ selection bar */

/** The bar of chosen questions (board "HND Papers"): how many, from how many papers, and the button that builds the PDF. */
export function SelectionBar({ count, papers, onClear, onMake }: { count: number; papers: number; onClear: () => void; onMake: () => void }) {
  const t = useT();
  const p = kp();
  return (
    <Foot>
      <Row gap={12}>
        <Col f1>
          <T w="800" numberOfLines={1}>
            {count === 1 ? t('hnd.chosenOne') : papers > 1 ? t('hnd.chosenFrom', { n: count, papers }) : t('hnd.chosen', { n: count })}
          </T>
          <LinkBtn label={t('hnd.clear')} color={p.sub} onPress={onClear} />
        </Col>
        <Btn sm tone="gold" icon="picture_as_pdf" label={t('hnd.makePdf', { n: count })} onPress={onMake} />
      </Row>
    </Foot>
  );
}

/* ------------------------------------------------------------------------------------------------ states */

export function SkeletonCards() {
  const t = useT();
  const p = kp();
  return (
    <View style={{ gap: 12 }} accessibilityLabel={t('hnd.loadingPapers')}>
      {[0, 1, 2].map((i) => (
        <KCard key={i}>
          <Row gap={12}>
            <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: p.track }} />
            <View style={{ flex: 1, gap: 8 }}>
              <View style={{ height: 16, width: '75%', borderRadius: 8, backgroundColor: p.track }} />
              <View style={{ height: 12, width: '50%', borderRadius: 6, backgroundColor: p.track }} />
            </View>
          </Row>
        </KCard>
      ))}
    </View>
  );
}

export function StateCard({ image, title, action, onAction }: { image: number; title: string; action?: string; onAction?: () => void }) {
  return (
    <KCard flat style={{ alignItems: 'center', gap: 12 }}>
      <MascotImage source={image} contentFit="contain" style={{ width: 110, height: 110 }} />
      <T k="b" w="700" center>
        {title}
      </T>
      {action && onAction ? <Btn sm tone="soft" label={action} onPress={onAction} /> : null}
    </KCard>
  );
}
