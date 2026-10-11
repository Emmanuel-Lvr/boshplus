import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, View, type ImageSourcePropType } from 'react-native';

import { images } from '@/assets';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { examLabel } from '@/data/library';
import { getPaperSubject, type PastPaper } from '@/data/past-questions';
import { colors, isDark, subjects, type SubjectKey } from '@/theme';

/** "Continue where you left off": the unfinished paper, with Ollie cheering you on. */
export function ContinueCard({ paper, answered, onContinue }: { paper: PastPaper; answered: number; onContinue: () => void }) {
  const subject = getPaperSubject(paper);
  const pct = Math.round((answered / paper.questions.length) * 100);
  return (
    <View className="overflow-hidden rounded-3xl bg-surface-container-lowest p-space-md" style={{ borderWidth: 2, borderColor: colors['primary-fixed'], boxShadow: `0 4px 0 0 ${colors['primary-fixed-dim']}` }}>
      <LinearGradient colors={['rgba(61,90,254,0.14)', 'rgba(61,90,254,0)']} start={{ x: 1, y: 0 }} end={{ x: 0.3, y: 0.8 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} pointerEvents="none" />
      <View className="flex-row items-start justify-between gap-2">
        <View className="min-w-0 flex-1">
          <Text variant="label-sm" weight="900" className="uppercase text-primary" style={{ letterSpacing: 0.8 }}>
            Continue where you left off
          </Text>
          <Text variant="label-sm" weight="800" className="mt-2 text-on-surface-variant" style={{ letterSpacing: 0.6 }}>
            {examLabel(paper)}
          </Text>
          <Text variant="headline-md" numberOfLines={2}>
            {subject.name} — {paper.label}
          </Text>
        </View>
        <View className="h-16 w-16 items-center justify-center rounded-2xl bg-primary-fixed">
          <Image source={images.mascotAvatar} contentFit="contain" style={{ width: 48, height: 48 }} accessibilityLabel="Professor Ollie cheering you on" />
        </View>
      </View>
      <View className="mt-4 gap-1.5">
        <View className="flex-row items-center justify-between">
          <Text variant="body-sm" weight="700" className="text-on-surface-variant">
            {answered} / {paper.questions.length} questions completed
          </Text>
          <Text variant="label-md" weight="900" className="text-primary">
            {pct}%
          </Text>
        </View>
        <ProgressBar value={pct} height={10} gloss />
      </View>
      <View className="mt-4">
        <TactileButton label="Continue Practice" radius={14} labelWeight="800" trailingIcon="arrow_forward" onPress={onContinue} />
      </View>
    </View>
  );
}

/** A subject in "Your Subjects"; tapping it filters the list. */
export function SubjectChipCard({ subjectKey, name, icon, art, papers, selected, onPress }: { subjectKey: SubjectKey; name: string; icon: string; /** The subject's illustration; without one the icon is drawn. */ art?: ImageSourcePropType; papers: number; selected: boolean; onPress: () => void }) {
  const c = subjects[subjectKey];
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={`${name}, ${papers} papers`} onPress={onPress}>
      {({ pressed }) => (
        <View
          className="items-center rounded-2xl px-4 py-3"
          style={{
            minWidth: 118,
            maxWidth: 170,
            backgroundColor: selected ? `${c.color}14` : colors['surface-container-lowest'],
            borderWidth: 2,
            borderColor: selected ? c.color : colors['surface-container-high'],
            transform: [{ translateY: pressed ? 3 : 0 }],
            boxShadow: pressed ? '0 0 0 0 transparent' : `0 3px 0 0 ${selected ? c.edge : colors['surface-container-high']}`,
          }}
        >
          {art ? (
            <Image source={art} contentFit="contain" style={{ width: 52, height: 52 }} accessibilityIgnoresInvertColors />
          ) : (
            <View className="h-12 w-12 items-center justify-center rounded-2xl" style={{ backgroundColor: selected ? c.color : `${c.color}22` }}>
              <Icon name={icon} size={26} color={selected ? '#ffffff' : isDark() ? c.color : c.edge} />
            </View>
          )}
          <Text variant="label-md" weight="800" className="mt-2 text-center" numberOfLines={2}>
            {name}
          </Text>
          <Text variant="label-sm" weight="600" className="text-on-surface-variant" style={{ letterSpacing: 0 }}>
            {papers} {papers === 1 ? 'paper' : 'papers'}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

/** "Smart Practice": a drill built from the questions the student got wrong. */
export function SmartPracticeCard({ weak, questions, minutes, xp, onStart }: { weak: string[]; questions: number; minutes: number; xp: number; onStart: () => void }) {
  const ready = questions > 0;
  return (
    <View className="overflow-hidden rounded-3xl p-space-md" style={{ backgroundColor: colors['tertiary-fixed'], boxShadow: `0 4px 0 0 ${colors['tertiary-fixed-dim']}` }}>
      <View className="flex-row items-start justify-between gap-2">
        <View className="min-w-0 flex-1">
          <View className="flex-row items-center gap-1.5">
            <Icon name="psychology" size={22} color={colors.tertiary} />
            <Text variant="headline-sm" className="text-on-tertiary-fixed">
              Smart Practice
            </Text>
          </View>
          <Text variant="body-sm" className="mt-1 text-on-tertiary-fixed-variant">
            Questions selected from topics you need to improve.
          </Text>
        </View>
        <Image source={images.celebrate} contentFit="contain" style={{ width: 64, height: 64 }} accessibilityLabel="Professor Ollie" />
      </View>

      {ready ? (
        <>
          <Text variant="label-sm" weight="800" className="mt-3 uppercase text-on-tertiary-fixed-variant" style={{ letterSpacing: 0.6 }}>
            You struggled with
          </Text>
          <View className="mt-1.5 flex-row flex-wrap gap-2">
            {weak.map((w) => (
              <View key={w} className="rounded-full bg-surface-container-lowest px-3 py-1.5">
                <Text variant="label-md" weight="800">
                  {w}
                </Text>
              </View>
            ))}
          </View>
          <View className="mt-3 flex-row items-center justify-between rounded-2xl bg-surface-container-lowest px-3.5 py-3">
            <View>
              <Text variant="label-sm" weight="800" className="uppercase text-outline" style={{ letterSpacing: 0.6 }}>
                We&apos;ve prepared
              </Text>
              <Text variant="label-lg" weight="900">
                {questions} questions · ≈ {minutes} min
              </Text>
            </View>
            <View className="rounded-full bg-secondary-container px-3 py-1.5">
              <Text variant="label-md" weight="900" className="text-on-secondary-container">
                +{xp} XP
              </Text>
            </View>
          </View>
        </>
      ) : (
        <View className="mt-3 rounded-2xl bg-surface-container-lowest px-3.5 py-3">
          <Text variant="body-sm" className="text-on-surface-variant">
            Sit a paper and BoshPlus will collect the questions you miss into a personalised drill, right here.
          </Text>
        </View>
      )}

      <View className="mt-4">
        <TactileButton
          label={ready ? 'Start Smart Practice' : 'Sit a paper first'}
          tone="tertiary"
          radius={14}
          labelWeight="800"
          trailingIcon={ready ? 'arrow_forward' : undefined}
          disabled={!ready}
          onPress={onStart}
        />
      </View>
    </View>
  );
}

const PERKS = [
  { icon: 'picture_as_pdf', label: 'PDF' },
  { icon: 'cloud_off', label: 'Offline' },
  { icon: 'fact_check', label: 'Marking' },
  { icon: 'auto_stories', label: 'More papers' },
];
const CHECKS = ['Download practice papers as PDFs', 'Marking scheme with explanations', 'Read them offline, no data needed', 'A fresh paper for every subject'];

/** Premium offline upsell, written as part of the study flow rather than an ad. */
export function OfflinePromoCard({ onUnlock }: { onUnlock: () => void }) {
  return (
    <View className="overflow-hidden rounded-3xl bg-surface-container-lowest p-space-md" style={{ borderWidth: 2, borderColor: colors['secondary-fixed'], boxShadow: `0 4px 0 0 ${colors['secondary-fixed-dim']}` }}>
      <LinearGradient colors={['rgba(253,199,58,0.22)', 'rgba(253,199,58,0)']} start={{ x: 1, y: 0 }} end={{ x: 0.2, y: 0.7 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} pointerEvents="none" />
      <View className="flex-row items-center gap-1 self-start rounded-full bg-secondary-fixed px-2.5 py-1">
        <Icon name="workspace_premium" size={14} color={colors['on-secondary-fixed']} />
        <Text variant="label-sm" weight="900" className="uppercase text-on-secondary-fixed" style={{ letterSpacing: 0.8 }}>
          BoshPlus Premium
        </Text>
      </View>
      <Text variant="headline-md" className="mt-2.5">
        Take your preparation offline.
      </Text>
      <Text variant="body-md" className="mt-1 text-on-surface-variant">
        Download your practice papers and study anywhere with BoshPlus Premium.
      </Text>

      <View className="mt-4 flex-row justify-between">
        {PERKS.map((p) => (
          <View key={p.label} className="items-center gap-1.5" style={{ width: '23%' }}>
            <View className="h-12 w-12 items-center justify-center rounded-2xl bg-primary-fixed">
              <Icon name={p.icon} size={24} color={colors.primary} />
            </View>
            <Text variant="label-sm" weight="800" className="text-on-surface-variant" style={{ letterSpacing: 0 }} numberOfLines={1}>
              {p.label}
            </Text>
          </View>
        ))}
      </View>

      <View className="mt-4 gap-2">
        {CHECKS.map((c) => (
          <View key={c} className="flex-row items-center gap-2">
            <Icon name="check_circle" size={18} color={colors.primary} />
            <Text variant="body-md" weight="700">
              {c}
            </Text>
          </View>
        ))}
      </View>

      <View className="mt-4">
        <TactileButton label="See Premium" tone="reward" radius={14} labelWeight="900" trailingIcon="workspace_premium" onPress={onUnlock} />
      </View>
    </View>
  );
}
