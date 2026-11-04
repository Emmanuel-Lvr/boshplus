import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { getSubjectsForAcademicPath } from '@/academic';
import { HND_SWE_SPECIALTY } from '@/academic/subjects';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import type { HndQuestion, PaperSummary } from '@/hnd/api';
import { useT, type Translate } from '@/i18n';
import { plainMaths } from '@/lib/maths-text';
import { usePremium } from '@/premium/store';
import { colors } from '@/theme';

/**
 * Building blocks of the HND past-papers screens, ported from the Stitch designs in docs/stitch/hnd-papers/
 * (Browse & Search, Paper Detail, Loading/Empty/Offline). Classes follow the Stitch HTML.
 */

/* ------------------------------------------------------------------------------------------------ header */

/** Stitch flow header: a square back button, title and subtitle, and the Premium pill when the student has it. */
export function HndHeader({ title, subtitle, onBack }: { title: string; subtitle: string; onBack: () => void }) {
  const premium = usePremium();
  const t = useT();
  return (
    <View className="flex-row items-center justify-between gap-2">
      <View className="min-w-0 flex-1 flex-row items-center gap-space-sm">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('tutor.back')}
          onPress={onBack}
          className="h-10 w-10 items-center justify-center rounded-xl bg-surface-container active:translate-y-[3px]"
          style={{ boxShadow: '0 3px 0 0 #c5c5d9' }}
        >
          <Icon name="arrow_back" size={20} color={colors['on-surface']} />
        </Pressable>
        <View className="min-w-0 flex-1">
          <Text variant="headline-sm" numberOfLines={1}>
            {title}
          </Text>
          <Text variant="label-sm" className="uppercase tracking-wider text-on-surface-variant" numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
      </View>
      {premium ? (
        <View className="flex-row items-center gap-1.5 rounded-full bg-secondary-container px-3 py-1.5" style={{ boxShadow: '0 3px 0 0 #5a4300' }}>
          <Icon name="stars" size={16} color={colors['on-secondary-container']} />
          <Text variant="label-sm" weight="800" className="tracking-wide text-on-secondary-container">
            PREMIUM
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------------------------------------ chips */

export function Chip({ label, on, onPress, small }: { label: string; on: boolean; onPress: () => void; small?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      className={`flex-row items-center gap-1 rounded-full ${small ? 'px-3 py-1' : 'px-3.5 py-1.5'} ${on ? 'bg-tertiary-container' : 'bg-surface-container-low'}`}
      style={{ boxShadow: `0 3px 0 0 ${on ? '#4f00d0' : '#e2dfff'}` }}
    >
      {on && !small ? <Icon name="tune" size={15} color={colors['on-tertiary-container']} /> : null}
      <Text variant={small ? 'label-sm' : 'label-md'} weight={on ? '800' : '600'} className={on ? 'text-on-tertiary-container' : 'text-on-surface-variant'} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export function ChipRow({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 4, gap: 8, alignItems: 'center' }}>
      {label ? (
        <Text variant="label-sm" weight="800" className="mr-1 uppercase tracking-wider text-on-surface-variant">
          {label}
        </Text>
      ) : null}
      {children}
    </ScrollView>
  );
}

/* ------------------------------------------------------------------------------------------------ subject tile */

const SWE_SUBJECTS = getSubjectsForAcademicPath('HND', HND_SWE_SPECIALTY);
const norm = (s: string | null | undefined) => (s ?? '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();

const TILE: Record<string, { bg: string; fg: string; edge: string }> = {
  compsci: { bg: 'bg-primary-fixed', fg: colors.primary, edge: '#bbc3ff' },
  math: { bg: 'bg-tertiary-fixed', fg: colors.tertiary, edge: '#cdbdff' },
  physics: { bg: 'bg-tertiary-fixed', fg: colors.tertiary, edge: '#cdbdff' },
  english: { bg: 'bg-secondary-container', fg: colors['on-secondary-container'], edge: '#e8b600' },
  economics: { bg: 'bg-secondary-container', fg: colors['on-secondary-container'], edge: '#e8b600' },
};

/** The icon and colours of a paper's subject (falls back to a document icon for subjects outside the SWE list). */
export function subjectLook(subject: string | null) {
  const s = SWE_SUBJECTS.find((x) => norm(x.name) === norm(subject));
  if (norm(subject) === 'engineering mathematics') return { icon: 'functions', ...TILE.math };
  return { icon: s?.icon ?? 'description', ...(TILE[s?.key ?? 'compsci'] ?? TILE.compsci) };
}

export function SubjectTile({ subject, size = 48 }: { subject: string | null; size?: number }) {
  const look = subjectLook(subject);
  return (
    <View className={`items-center justify-center rounded-2xl ${look.bg}`} style={{ width: size, height: size, boxShadow: `0 3px 0 0 ${look.edge}` }}>
      <Icon name={look.icon} size={Math.round(size * 0.54)} color={look.fg} />
    </View>
  );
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

function Dot() {
  return <View className="h-1 w-1 rounded-full bg-outline-variant" />;
}

export function MetaRow({ items }: { items: (string | null | undefined)[] }) {
  const shown = items.filter(Boolean) as string[];
  return (
    <View className="mt-1 flex-row flex-wrap items-center gap-x-1.5 gap-y-0.5">
      {shown.map((t, i) => (
        <View key={i} className="flex-row items-center gap-1.5">
          {i > 0 ? <Dot /> : null}
          <Text variant="body-sm" className="text-on-surface-variant">
            {t}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function PaperCard({ paper, onPress, badge }: { paper: PaperSummary; onPress: () => void; /** Shown above the paper (the Exam Centre's source badge). */ badge?: ReactNode }) {
  const t = useT();
  const subject = paper.subject ?? t('hnd.paper');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('hnd.cardA11y', { year: paper.year ?? '', subject, n: paper.questionCount })}
      onPress={onPress}
      className="rounded-[20px] bg-surface-container-lowest p-space-md active:translate-y-[3px]"
      style={{ boxShadow: '0 4px 0 0 #e2dfff' }}
    >
      {badge ? <View className="mb-2">{badge}</View> : null}
      <View className="flex-row items-center gap-3">
        <SubjectTile subject={paper.subject} />
        <View className="min-w-0 flex-1">
          <Text variant="headline-sm" className="text-on-surface" numberOfLines={2}>
            HND {paper.year ?? ''} · {subject}
          </Text>
          <MetaRow items={[t('hnd.questionCount', { n: paper.questionCount }), hours(paper, t), paper.paperNumber ? t('library.paperN', { n: paper.paperNumber }) : null]} />
        </View>
        <View className="h-8 w-8 items-center justify-center rounded-full bg-surface-container-low">
          <Icon name="chevron_right" size={20} color={colors['on-surface-variant']} />
        </View>
      </View>
    </Pressable>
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

/** A question as a card with its tick box (Stitch Paper Detail). `source` adds where it comes from (search results). */
export function QuestionCard({ q, checked, onToggle, source }: { q: HndQuestion; checked: boolean; onToggle: () => void; source?: string }) {
  const t = useT();
  return (
    <View className="flex-row items-start gap-space-sm rounded-xl bg-surface-container-lowest p-space-md" style={{ boxShadow: '0 3px 0 0 #e2dfff' }}>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} accessibilityLabel={t('hnd.choose', { n: q.number })} onPress={onToggle} hitSlop={10} className="h-12 w-10 items-center pt-0.5">
        <View
          className={`h-7 w-7 items-center justify-center rounded-lg ${checked ? 'bg-tertiary' : 'bg-surface-container-high'}`}
          style={{ boxShadow: `0 2px 0 0 ${checked ? '#4f00d0' : '#c5c5d9'}` }}
        >
          {checked ? <Icon name="check" size={18} color={colors['on-tertiary']} /> : null}
        </View>
      </Pressable>
      <View className="min-w-0 flex-1">
        {source ? (
          <Text variant="label-sm" weight="700" className="mb-1 uppercase tracking-wide text-primary" numberOfLines={1}>
            {source}
          </Text>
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
    </View>
  );
}

/* ------------------------------------------------------------------------------------------------ selection bar */

export function SelectionBar({ count, papers, onClear, onMake }: { count: number; papers: number; onClear: () => void; onMake: () => void }) {
  const t = useT();
  return (
    <View className="mx-margin flex-row items-center justify-between gap-space-sm rounded-2xl bg-surface-container-lowest px-space-md py-space-sm" style={{ boxShadow: '0 -8px 20px rgba(25,25,48,0.08), 0 3px 0 0 #e2dfff' }}>
      <View className="min-w-0 flex-1 flex-row items-center gap-space-xs">
        <View className="h-8 w-8 items-center justify-center rounded-full" style={{ backgroundColor: 'rgba(61,90,254,0.1)' }}>
          <Icon name="checklist" size={18} color={colors.primary} />
        </View>
        <View className="min-w-0 flex-1">
          <Text variant="label-md" weight="700" className="text-on-surface" numberOfLines={1}>
            {count === 1 ? t('hnd.chosenOne') : papers > 1 ? t('hnd.chosenFrom', { n: count, papers }) : t('hnd.chosen', { n: count })}
          </Text>
          <Pressable accessibilityRole="button" onPress={onClear} hitSlop={8}>
            <Text variant="label-sm" weight="700" className="text-primary">
              {t('hnd.clear')}
            </Text>
          </Pressable>
        </View>
      </View>
      <TactileButton label={t('hnd.makePdf', { n: count })} size="sm" bgColor={colors.tertiary} edgeColor="#4f00d0" flex onPress={onMake} />
    </View>
  );
}

/* ------------------------------------------------------------------------------------------------ states */

export function SkeletonCards() {
  const t = useT();
  return (
    <View className="gap-3" accessibilityLabel={t('hnd.loadingPapers')}>
      {[0, 1, 2].map((i) => (
        <View key={i} className="rounded-[20px] bg-surface-container-lowest p-space-md" style={{ boxShadow: '0 4px 0 0 #e2dfff' }}>
          <View className="flex-row items-center gap-3">
            <View className="h-12 w-12 rounded-2xl bg-surface-container" />
            <View className="flex-1 gap-2">
              <View className="h-4 w-3/4 rounded-full bg-surface-container" />
              <View className="h-3 w-1/2 rounded-full bg-surface-container-low" />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

export function StateCard({ image, title, action, onAction }: { image: number; title: string; action?: string; onAction?: () => void }) {
  return (
    <View className="items-center gap-space-sm rounded-2xl bg-surface-container-low px-space-md py-space-lg" style={{ boxShadow: '0 4px 0 0 #e2dfff' }}>
      <Image source={image} contentFit="contain" style={{ width: 110, height: 110 }} />
      <Text variant="body-lg" weight="700" className="text-center text-on-surface">
        {title}
      </Text>
      {action && onAction ? <TactileButton label={action} tone="outline" size="sm" onPress={onAction} /> : null}
    </View>
  );
}
