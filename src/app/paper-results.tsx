import { Image } from 'expo-image';
import { Redirect, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { images } from '@/assets';
import { ScoreRing } from '@/components/game/ScoreRing';
import { Screen } from '@/components/layout/Screen';
import { PaperShareCard, paperVerdict } from '@/components/share/ShareCard';
import { ShareCardButton } from '@/components/share/ShareCardButton';
import { Icon } from '@/components/ui/Icon';
import { PopIn, Reveal } from '@/components/ui/motion';
import { Surface } from '@/components/ui/Surface';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { pathInfo } from '@/academic';
import { getPaper, getPaperSubject } from '@/data/past-questions';
import { paperReviewPrompt } from '@/data/tutor-handoff';
import { useT } from '@/i18n';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useSettingsStore } from '@/store/settings';
import { useAcademicPath } from '@/store/academic';
import { usePapersStore } from '@/store/papers';
import { useUserStore } from '@/store/user';
import { colors, game, isDark, shadowSm } from '@/theme';

/** A score at or above this earns the trophy pose. */
const TROPHY_PCT = 80;
/** A score below this gets the gentle "oops" pose, never a harsh one. */
const OOPS_PCT = 50;

const mmss = (t: number) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;

/** Encouraging, never shaming (design principle: low pressure). */
function verdict(pct: number) {
  if (pct >= 80) return { title: 'Excellent work!', note: 'You’re well on track for exam day.', color: '#16A34A' };
  if (pct >= 50) return { title: 'Good effort!', note: 'A little more practice on the missed ones and you’ll get there.', color: colors['primary-container'] };
  return { title: 'Keep practising!', note: 'Every attempt builds your memory. Review the answers below and try again.', color: game.orange };
}

export default function PaperResultsScreen() {
  const router = useRouter();
  const t = useT();
  const language = useSettingsStore((st) => st.language);
  const last = usePapersStore((s) => s.last);
  const reward = useUserStore((s) => s.lastReward);
  const leveledUp = reward?.source === 'paper' && reward.toLevel > reward.fromLevel ? reward.toLevel : null;
  const path = useAcademicPath();
  // A result left over from another academic path is not shown.
  const paper = getPaper(path, last?.paperId);

  const finished = !!last && !!paper;
  const scorePct = last ? Math.round((last.correct / last.total) * 100) : 0;
  // Results arrive with a feel that matches the score.
  useEffect(() => {
    if (!finished) return;
    if (scorePct >= 80) haptic.success();
    else haptic.tap();
    // A level-up is its own moment; a strong score gets the finishing chime; a weaker one stays quiet.
    if (leveledUp) playSound('levelUp');
    else if (scorePct >= 80) playSound('complete');
  }, [finished, scorePct, leveledUp]);

  if (!last || !paper) return <Redirect href="/past-questions" />;

  const subject = getPaperSubject(paper);
  const exam = pathInfo(paper.academicPath);
  const pct = Math.round((last.correct / last.total) * 100);
  const v = verdict(pct);
  const xp = last.correct * 10;
  const paperLine = `${subject.name} · ${exam.short} · ${paper.label}`;
  const mistakes = paper.questions
    .map((question, i) => ({ question, i, picked: last.answers[i] }))
    .filter(({ question, picked }) => picked !== question.correct);

  return (
    <Screen
      tabBar={false}
      headerPadding={16}
      bottomPad={32}
      header={
        <>
          <Pressable accessibilityRole="button" accessibilityLabel="Close results" onPress={() => router.replace('/past-questions')} className="h-11 w-11 items-center justify-center rounded-full">
            <Icon name="close" size={24} color={colors['on-surface-variant']} />
          </Pressable>
          <Text variant="headline-sm">Paper Results</Text>
          <View className="h-11 w-11" />
        </>
      }
    >
      <View className="gap-space-md px-margin pt-space-md">
        <Surface className="items-center gap-space-sm overflow-hidden rounded-2xl bg-surface-container-lowest p-space-lg">
          <View className="rounded-full bg-primary-fixed px-3 py-1">
            <Text variant="label-sm" weight="800" className="tracking-wide text-on-primary-fixed" style={{ textTransform: 'uppercase' }}>
              {paperLine}
            </Text>
          </View>
          <View className="flex-row items-center gap-space-md">
            <ScoreRing percent={pct} color={v.color} label={`${last.correct}/${last.total}`} />
            {pct >= TROPHY_PCT ? (
              <Image source={images.trophy} contentFit="contain" style={{ width: 104, height: 115 }} accessibilityLabel="Ollie holding a trophy" />
            ) : pct < OOPS_PCT ? (
              <Image source={images.oops} contentFit="contain" style={{ width: 112, height: 110 }} accessibilityLabel="Ollie winces kindly" />
            ) : (
              <Image source={images.tutor} contentFit="contain" style={{ width: 96, height: 114 }} accessibilityLabel="Professor Ollie" />
            )}
          </View>
          {leveledUp ? (
            <PopIn delay={700}>
              <View className="flex-row items-center gap-1.5 rounded-full bg-secondary-container px-3 py-1">
                <Icon name="military_tech" size={16} color={colors['on-secondary-container']} />
                <Text variant="label-md" weight="800" className="text-on-secondary-container">
                  Level {leveledUp} unlocked!
                </Text>
              </View>
            </PopIn>
          ) : null}
          <Text variant="headline-lg-mobile" className="text-center">
            {v.title}
          </Text>
          <Text variant="body-md" className="max-w-xs text-center text-on-surface-variant">
            {v.note}
          </Text>

          <View className="mt-1 w-full flex-row gap-space-sm">
            {[
              { icon: 'check_circle', value: `${last.correct}`, label: 'Correct', color: '#16A34A' },
              { icon: 'timer', value: mmss(last.seconds), label: 'Time', color: colors.primary },
              { icon: 'bolt', value: `+${xp}`, label: 'XP earned', color: colors.secondary },
            ].map((s, n) => (
              <Reveal key={s.label} index={n + 2} step={110} className="flex-1 items-center rounded-xl bg-surface-container-low py-2.5" style={{ boxShadow: shadowSm }}>
                <Icon name={s.icon} size={20} color={s.color} />
                <Text variant="stats-counter" style={{ fontSize: 18, lineHeight: 22 }}>
                  {s.value}
                </Text>
                <Text variant="label-sm" weight="700" className="uppercase text-on-surface-variant" style={{ fontSize: 10, letterSpacing: 0.4 }}>
                  {s.label}
                </Text>
              </Reveal>
            ))}
          </View>
          <View className="w-full pt-1">
            <ShareCardButton
              label={t('share.result')}
              tone="soft"
              size="md"
              height={44}
              edgeSize={3}
              labelWeight="700"
              card={<PaperShareCard paper={paperLine} correct={last.correct} total={last.total} />}
              cardLabel={t('share.paper.a11y', { paper: paperLine, score: `${last.correct}/${last.total}`, verdict: t(`share.paper.${paperVerdict(pct)}`) })}
            />
          </View>
        </Surface>

        <View className="gap-space-sm">
          <View className="flex-row items-center justify-between px-1">
            <Text variant="headline-sm">{mistakes.length ? 'Review your answers' : 'Perfect score!'}</Text>
            {mistakes.length ? (
              <View className="rounded-full bg-error-container px-2.5 py-0.5">
                <Text variant="label-sm" className="text-on-error-container">
                  {mistakes.length} to review
                </Text>
              </View>
            ) : null}
          </View>

          {mistakes.length === 0 ? (
            <Surface elevation="sm" className="flex-row items-center gap-3 rounded-xl bg-surface-container-lowest p-space-md">
              <Icon name="verified" size={28} color="#16A34A" />
              <Text variant="body-md" className="flex-1 text-on-surface-variant">
                You answered every question correctly. Try an older paper or another subject next.
              </Text>
            </Surface>
          ) : (
            mistakes.map(({ question, i, picked }, n) => (
              <Reveal key={question.id} index={n + 4}>
                <Surface elevation="sm" className="gap-2.5 rounded-xl bg-surface-container-lowest p-space-md">
                  <Text variant="label-sm" weight="800" className="text-on-surface-variant">
                    QUESTION {i + 1}
                  </Text>
                  <Text variant="body-md" weight="700">
                    {question.prompt}
                  </Text>
                  <View className="flex-row items-start gap-2 rounded-lg p-2.5" style={{ backgroundColor: isDark() ? '#2a1219' : '#fff1f2' }}>
                    <Icon name="cancel" size={18} color={colors.error} />
                    <Text variant="body-sm" className="flex-1" style={{ color: isDark() ? '#fecdd3' : '#881337' }}>
                      <Text variant="body-sm" weight="800" style={{ color: isDark() ? '#fecdd3' : '#881337' }}>
                        Your answer:{' '}
                      </Text>
                      {question.options[picked]}
                    </Text>
                  </View>
                  <View className="flex-row items-start gap-2 rounded-lg p-2.5" style={{ backgroundColor: isDark() ? '#10281a' : '#f0fdf4' }}>
                    <Icon name="check_circle" size={18} color="#16A34A" />
                    <Text variant="body-sm" className="flex-1" style={{ color: isDark() ? '#bbf7d0' : '#14532d' }}>
                      <Text variant="body-sm" weight="800" style={{ color: isDark() ? '#bbf7d0' : '#14532d' }}>
                        Correct answer:{' '}
                      </Text>
                      {question.options[question.correct]}
                    </Text>
                  </View>
                  <Text variant="body-sm" className="text-on-surface-variant" style={{ lineHeight: 19 }}>
                    {question.explanation.map((seg) => seg.text).join('')}
                  </Text>
                </Surface>
              </Reveal>
            ))
          )}
        </View>

        <View className="gap-space-sm pt-1">
          <TactileButton
            label="Try this paper again"
            radius={12}
            labelWeight="800"
            leadingIcon="refresh"
            onPress={() => router.replace({ pathname: '/quiz', params: { paper: paper.id } })}
          />
          <TactileButton
            label={t('paper.explain')}
            tone="tertiary"
            size="md"
            labelWeight="700"
            leadingIcon="smart_toy"
            onPress={() =>
              mistakes.length === 0
                ? router.push('/tutor')
                : openTutorWith(
                    paperReviewPrompt(
                      mistakes.map(({ question, picked }) => ({ question, picked })),
                      { subject: subject.name, year: paper.label, score: `${last.correct}/${last.total}` },
                      language,
                    ),
                  )
            }
          />
          <TactileButton
            label="Back to practice papers"
            tone="soft"
            size="md"
            height={44}
            edgeSize={3}
            labelWeight="700"
            onPress={() => router.replace('/past-questions')}
          />
        </View>
      </View>
    </Screen>
  );
}
