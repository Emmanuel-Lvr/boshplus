import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';

import { images } from '@/assets';
import { LanguageTile, languageColors, MiniCode, Pill, SectionTitle } from '@/components/code/parts';
import { openProject, startExercise } from '@/components/code/start';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { PressScale, Reveal } from '@/components/ui/motion';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { useProgress, useStreak } from '@/store/user';
import { CHALLENGES, type Challenge } from '@/studytools/code/challenges';
import { getLanguage, grammarFor, LANGUAGES } from '@/studytools/code/languages';
import { challengeProgress, nextExercise, sortedProjects, useCodeStore, type Project } from '@/studytools/code/store';
import { colors, game } from '@/theme';

const LEVEL_TONE: Record<Challenge['level'], { bg: string; fg: string }> = {
  Beginner: { bg: colors['primary-fixed'], fg: colors.primary },
  Intermediate: { bg: colors['tertiary-fixed'], fg: colors.tertiary },
  Advanced: { bg: 'rgba(255,77,106,0.14)', fg: game['rose-edge'] },
  'Web Dev': { bg: 'rgba(34,197,94,0.16)', fg: game['mint-edge'] },
};

const ago = (at: number): string => {
  const m = Math.max(0, Math.round((Date.now() - at) / 60000));
  if (m < 1) return 'Just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'Yesterday' : `${d} days ago`;
};

/** The Code Playground's home: continue where you left off, practise, or pick a language. */
export default function CodePlaygroundHome() {
  const router = useRouter();
  useToolUsed('code');
  const streak = useStreak();
  const { totalXp } = useProgress();
  const projects = useCodeStore((s) => s.projects);
  const exercisesDone = useCodeStore((s) => s.exercisesDone);
  const paid = useCodeStore((s) => s.challengesPaid);
  const deleteProject = useCodeStore((s) => s.deleteProject);

  const recents = useMemo(() => sortedProjects(projects).slice(0, 8), [projects]);
  const nextChallenge = CHALLENGES.find((c) => !paid.includes(c.id));

  const resume = (p: Project) => {
    haptic.tap();
    openProject(router, p.id, p.language);
  };
  const confirmDelete = (p: Project) =>
    Alert.alert('Delete this project?', `"${p.name}" will be removed from this phone. This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteProject(p.id) },
    ]);

  return (
    <ToolScreen title="Code Playground" subtitle="BoshPlus Study Tools" tool="code" fallback="/study-tools">
      <View className="gap-space-lg px-gutter">
        {/* Real numbers only: the streak and XP the student has. */}
        <View className="flex-row items-center gap-space-xs">
          <Pill label={`${streak} ${streak === 1 ? 'Day' : 'Days'}`} icon="local_fire_department" bg="rgba(255,143,31,0.16)" fg={game['orange-edge']} />
          <Pill label={`${totalXp} XP`} icon="bolt" bg="rgba(255,201,60,0.3)" fg={game['yellow-edge']} />
        </View>

        <Reveal index={0}>
          <View className="overflow-hidden rounded-3xl p-space-lg" style={{ backgroundColor: colors['primary-container'], boxShadow: `0 4px 0 0 ${colors.primary}` }}>
            <View className="flex-row items-center gap-2">
              <View className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: 'rgba(255,255,255,0.18)' }}>
                <Icon name="terminal" size={22} color={colors['on-primary']} />
              </View>
              <View>
                <Text variant="label-sm" weight="900" className="uppercase tracking-widest" style={{ color: game.yellow }}>
                  Code on your phone
                </Text>
                <Text variant="headline-md" weight="900" style={{ color: colors['on-primary'] }}>
                  Start Coding
                </Text>
              </View>
            </View>
            <Text variant="body-md" className="mt-space-sm" style={{ color: 'rgba(255,255,255,0.88)' }}>
              Write code, run it, and get help from Ollie. Python, JavaScript and web pages run right here.
            </Text>
            <View className="mt-space-md flex-row items-center gap-space-md">
              <TactileButton label="New Playground" tone="reward" size="md" trailingIcon="bolt" labelWeight="900" onPress={() => router.push('/study-tools/code-languages')} />
              <Pressable accessibilityRole="button" onPress={() => router.push('/study-tools/code-languages')} className="min-h-[44px] flex-row items-center gap-1">
                <Text variant="label-lg" weight="800" style={{ color: colors['on-primary'] }}>
                  Browse Languages
                </Text>
                <Icon name="arrow_forward" size={18} color={colors['on-primary']} />
              </Pressable>
            </View>
          </View>
        </Reveal>

        <Reveal index={1}>
          <View className="flex-row items-center gap-space-sm rounded-2xl bg-surface-container-lowest p-space-sm" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
            <Image source={images.mascotAvatar} contentFit="contain" style={{ width: 56, height: 56 }} accessibilityLabel="Ollie" />
            <View className="min-w-0 flex-1 gap-1">
              <View className="flex-row flex-wrap items-center gap-1.5">
                <Text variant="label-sm" weight="900" className="uppercase tracking-wider text-tertiary">
                  Prof. Ollie&apos;s spark
                </Text>
                {nextChallenge ? <Pill label={`+${nextChallenge.xp} XP ready`} bg="rgba(255,201,60,0.3)" fg={game['yellow-edge']} /> : null}
              </View>
              <Text variant="body-sm" className="text-on-surface-variant">
                {nextChallenge
                  ? `Try ${nextChallenge.title}: finishing every exercise pays ${nextChallenge.xp} XP, once.`
                  : 'You have finished every practice challenge. Build something of your own in the Web Playground.'}
              </Text>
            </View>
          </View>
        </Reveal>

        {/* Continue coding */}
        <View className="gap-space-sm">
          <SectionTitle icon="history" title="Continue Coding" note={recents.length > 0 ? `${Object.keys(projects).length} ${Object.keys(projects).length === 1 ? 'project' : 'projects'}` : undefined} />
          {recents.length === 0 ? (
            <View className="items-center gap-2 rounded-2xl bg-surface-container-low p-space-md">
              <Text variant="body-md" weight="700" className="text-center">
                Nothing here yet
              </Text>
              <Text variant="body-sm" className="text-center text-on-surface-variant">
                Your projects are saved on this phone as you type. Start one and it will show up here.
              </Text>
            </View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 16, paddingBottom: 6 }} style={{ marginHorizontal: -16 }}>
              {recents.map((p) => {
                const lang = getLanguage(p.language)!;
                const file = p.files[0];
                const { bg, fg } = languageColors(lang.accent);
                return (
                  <Pressable
                    key={p.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${p.name}, ${lang.name}, ${ago(p.updatedAt)}. Press to resume. Long press to delete.`}
                    onPress={() => resume(p)}
                    onLongPress={() => confirmDelete(p)}
                    style={{ width: 250, backgroundColor: colors['surface-container-lowest'], borderRadius: 20, padding: 14, gap: 10, boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}
                  >
                    <View className="flex-row items-center justify-between">
                      <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: bg }}>
                        <Text variant="label-sm" weight="800" style={{ color: fg }}>
                          {lang.name}
                        </Text>
                      </View>
                      <Text variant="label-sm" weight="700" className="text-on-surface-variant">
                        {ago(p.updatedAt)}
                      </Text>
                    </View>
                    <Text variant="headline-sm" numberOfLines={1}>
                      {p.name}
                    </Text>
                    <MiniCode code={file?.content ?? ''} grammar={grammarFor(p.language, file?.name ?? '')} lines={4} />
                    <View className="h-11 flex-row items-center justify-center gap-1 rounded-xl" style={{ backgroundColor: colors['primary-container'] }}>
                      <Text variant="label-lg" weight="800" style={{ color: colors['on-primary'] }}>
                        Resume
                      </Text>
                      <Icon name="play_arrow" size={18} color={colors['on-primary']} />
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </View>

        {/* Practice challenges */}
        <View className="gap-space-sm">
          <SectionTitle icon="trophy" title="Practice Challenges" note="Checked by running your code" />
          {CHALLENGES.map((c, i) => {
            const prog = challengeProgress(c.id, exercisesDone);
            const finished = prog.done === prog.total;
            const tone = LEVEL_TONE[c.level];
            const next = nextExercise(c.id, exercisesDone);
            const nextIndex = c.exercises.findIndex((e) => e.id === next);
            return (
              <Reveal key={c.id} index={i + 2}>
                <View className="gap-space-sm rounded-2xl bg-surface-container-lowest p-space-md" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
                  <View className="flex-row items-start gap-space-sm">
                    <View className="h-12 w-12 items-center justify-center rounded-2xl" style={{ backgroundColor: tone.bg }}>
                      <Icon name={c.icon} size={26} color={tone.fg} />
                    </View>
                    <View className="min-w-0 flex-1 gap-1">
                      <View className="flex-row items-center justify-between gap-2">
                        <Text variant="headline-sm" numberOfLines={1} className="shrink" style={{ fontSize: 17 }}>
                          {c.title}
                        </Text>
                        <Pill label={paid.includes(c.id) ? 'Earned' : `+${c.xp} XP`} bg="rgba(255,201,60,0.3)" fg={game['yellow-edge']} weight="900" />
                      </View>
                      <View className="flex-row items-center gap-2">
                        <Pill label={c.level} bg={tone.bg} fg={tone.fg} />
                        <View className="flex-row items-center gap-1">
                          <Icon name="schedule" size={14} color={colors['on-surface-variant']} />
                          <Text variant="label-sm" weight="700" className="text-on-surface-variant">
                            {c.minutes} mins
                          </Text>
                        </View>
                      </View>
                    </View>
                  </View>
                  <Text variant="body-sm" className="text-on-surface-variant">
                    {c.summary}
                  </Text>
                  {prog.done > 0 ? (
                    <View className="gap-1">
                      <View className="flex-row justify-between">
                        <Text variant="label-sm" weight="700" className="text-on-surface-variant">
                          Progress: {prog.done} / {prog.total} exercises
                        </Text>
                        <Text variant="label-sm" weight="900" className="text-primary">
                          {Math.round((prog.done / prog.total) * 100)}%
                        </Text>
                      </View>
                      <ProgressBar value={(prog.done / prog.total) * 100} height={10} />
                    </View>
                  ) : null}
                  <TactileButton
                    label={finished ? 'Review exercises' : prog.done > 0 ? `Continue Exercise ${nextIndex + 1}` : 'Start Challenge'}
                    tone={prog.done > 0 && !finished ? 'primary' : 'soft'}
                    size="md"
                    fullWidth
                    trailingIcon={finished ? 'replay' : 'bolt'}
                    labelWeight="800"
                    onPress={() => next && startExercise(router, next, c.language)}
                  />
                </View>
              </Reveal>
            );
          })}
        </View>

        {/* Explore languages */}
        <View className="gap-space-sm">
          <SectionTitle icon="language" title="Explore Languages" note={`${LANGUAGES.length} available`} />
          <View className="flex-row flex-wrap gap-space-sm">
            {LANGUAGES.map((l) => {
              const action = l.run === 'web' ? 'Web preview' : l.run ? 'Run code' : 'Editor only';
              return (
                <View key={l.id} style={{ width: '48%', flexGrow: 1 }}>
                  <PressScale
                    accessibilityRole="button"
                    accessibilityLabel={`${l.name}. ${action}.`}
                    onPress={() => {
                      haptic.tap();
                      router.push({ pathname: '/study-tools/code-templates', params: { language: l.id } });
                    }}
                    scaleTo={0.97}
                  >
                    <View className="gap-2 rounded-2xl bg-surface-container-lowest p-space-sm" style={{ minHeight: 132, boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
                      <View className="flex-row items-center justify-between">
                        <LanguageTile language={l} size={40} />
                        {l.gce ? <Pill label="GCE" bg={colors['surface-container']} fg={colors['on-surface-variant']} /> : null}
                      </View>
                      <View>
                        <Text variant="body-lg" weight="900" numberOfLines={1}>
                          {l.name.replace(/ \(.*\)$/, '')}
                        </Text>
                        <Text variant="label-sm" className="text-on-surface-variant" numberOfLines={1}>
                          {l.runtime}
                        </Text>
                      </View>
                      <View className="mt-auto flex-row items-center gap-1">
                        <Icon name={l.run ? 'bolt' : 'edit_note'} size={15} color={l.run ? colors.primary : colors['on-surface-variant']} />
                        <Text variant="label-sm" weight="800" style={{ color: l.run ? colors.primary : colors['on-surface-variant'] }}>
                          {action}
                        </Text>
                      </View>
                    </View>
                  </PressScale>
                </View>
              );
            })}
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Need help writing syntax? Ask Professor Ollie"
          onPress={() => router.push('/tutor')}
          className="flex-row items-center gap-space-sm rounded-2xl p-space-md"
          style={{ backgroundColor: colors['tertiary-fixed'] }}
        >
          <View className="h-12 w-12 items-center justify-center rounded-xl" style={{ backgroundColor: colors.tertiary }}>
            <Icon name="smart_toy" size={26} color={colors['on-tertiary']} />
          </View>
          <View className="min-w-0 flex-1">
            <Text variant="body-lg" weight="900" style={{ color: colors['on-tertiary-fixed'] }}>
              Need help writing syntax?
            </Text>
            <Text variant="body-sm" style={{ color: colors['on-tertiary-fixed-variant'] }}>
              Ask Professor Ollie for hints. In the editor, Ask Ollie sends your code along.
            </Text>
          </View>
          <Icon name="chevron_right" size={24} color={colors['on-tertiary-fixed']} />
        </Pressable>
      </View>
    </ToolScreen>
  );
}
