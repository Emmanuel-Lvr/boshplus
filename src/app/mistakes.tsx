import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { images } from '@/assets';
import { MistakeCard } from '@/components/game/MistakeCard';
import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { PopIn } from '@/components/ui/motion';
import { Surface } from '@/components/ui/Surface';
import { TactileButton } from '@/components/ui/TactileButton';
import { weakSpotsPrompt } from '@/data/tutor-handoff';
import { useT } from '@/i18n';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useSettingsStore } from '@/store/settings';
import { Text } from '@/components/ui/Text';
import { prioritise, resolveMistakes, REVIEW_BATCH } from '@/data/mistakes';
import { useAcademicPath } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { colors, game, shadowSm, subjects } from '@/theme';

export default function MistakesScreen() {
  const router = useRouter();
  const t = useT();
  const language = useSettingsStore((st) => st.language);
  const path = useAcademicPath();
  const items = useMistakesStore((s) => s.items);
  const lastReview = useMistakesStore((s) => s.lastReview);
  const setLastReview = useMistakesStore((s) => s.setLastReview);
  const [filter, setFilter] = useState<string | null>(null);

  const all = useMemo(() => prioritise(resolveMistakes(path, items)), [path, items]);
  const bySubject = useMemo(() => {
    const map = new Map<string, { name: string; key: (typeof all)[number]['subject']['key']; count: number }>();
    for (const e of all) {
      const cur = map.get(e.subject.id);
      if (cur) cur.count += 1;
      else map.set(e.subject.id, { name: e.subject.name, key: e.subject.key, count: 1 });
    }
    return [...map.entries()];
  }, [all]);

  // If the chosen subject has no mistakes left, show everything again.
  const activeFilter = filter && bySubject.some(([id]) => id === filter) ? filter : null;
  const visible = activeFilter ? all.filter((e) => e.subject.id === activeFilter) : all;
  const batch = Math.min(REVIEW_BATCH, visible.length);

  const startReview = () => {
    setLastReview(null);
    router.push({ pathname: '/quiz', params: { mode: 'mistakes', ...(activeFilter ? { subject: activeFilter } : {}) } });
  };

  // The few most-missed questions of the chosen subject (or of everything), handed to the tutor to find the pattern.
  const coach = () =>
    openTutorWith(
      weakSpotsPrompt(
        visible.slice(0, 4).map((e) => ({ question: e.question, picked: e.mistake.lastPicked })),
        activeFilter ? (visible[0]?.subject.name ?? null) : null,
        language,
      ),
    );

  return (
    <Screen
      tabBar={false}
      headerPadding={8}
      header={<FlowHeader title="My Mistakes" />}
      bottomPad={visible.length ? 24 : 40}
      footer={
        visible.length ? (
          <View className="w-full max-w-[640px] self-center px-gutter py-space-md">
            <TactileButton
              label={`Fix ${batch} now (+${batch * 10} XP)`}
              radius={12}
              labelWeight="800"
              leadingIcon="healing"
              trailingIcon="arrow_forward"
              onPress={startReview}
            />
          </View>
        ) : undefined
      }
    >
      <View className="gap-space-md px-gutter pt-space-md">
        {lastReview ? (
          <View className="flex-row items-center gap-2.5 rounded-xl p-space-sm" style={{ backgroundColor: '#f0fdf4', boxShadow: shadowSm }}>
            <Icon name={lastReview.fixed === lastReview.total ? 'verified' : 'trending_up'} size={22} color="#16A34A" />
            <Text variant="body-sm" className="flex-1" style={{ color: '#14532d' }}>
              <Text variant="body-sm" weight="800" style={{ color: '#14532d' }}>
                {lastReview.fixed === lastReview.total ? 'Perfect! ' : lastReview.fixed === 0 ? 'Keep going! ' : 'Nice work! '}
              </Text>
              You fixed {lastReview.fixed} of {lastReview.total}
              {lastReview.fixed < lastReview.total ? '. The rest stay here until you get them right.' : '.'}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" onPress={() => setLastReview(null)} hitSlop={8}>
              <Icon name="close" size={18} color="#14532d" />
            </Pressable>
          </View>
        ) : null}

        {all.length === 0 ? (
          <Surface className="items-center gap-3 rounded-2xl bg-surface-container-lowest p-space-lg">
            <PopIn>
              <Image source={images.done} contentFit="contain" style={{ width: 154, height: 144 }} accessibilityLabel="Ollie with a finished checklist" />
            </PopIn>
            <Text variant="headline-md" className="text-center">
              No mistakes to fix!
            </Text>
            <Text variant="body-md" className="max-w-xs text-center text-on-surface-variant">
              When you get a question wrong, it lands here so you can practise it until you get it right.
            </Text>
            <View className="mt-1 w-full">
              <TactileButton label="Try a practice paper" radius={12} labelWeight="800" trailingIcon="arrow_forward" onPress={() => router.replace('/past-questions')} />
            </View>
          </Surface>
        ) : (
          <>
            <Surface className="gap-3 rounded-2xl bg-surface-container-lowest p-space-md">
              <View className="flex-row items-center gap-3.5">
                <View className="h-14 w-14 items-center justify-center rounded-2xl" style={{ backgroundColor: colors['error-container'], boxShadow: `0 3px 0 0 ${colors['error-container']}` }}>
                  <Icon name="healing" size={30} color={colors.error} />
                </View>
                <View className="min-w-0 flex-1">
                  <Text variant="headline-md">
                    {all.length} {all.length === 1 ? 'question' : 'questions'} to fix
                  </Text>
                  <Text variant="body-sm" className="text-on-surface-variant">
                    Get each one right in review to clear it.
                  </Text>
                </View>
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: activeFilter === null }}
                  onPress={() => setFilter(null)}
                  className="h-9 flex-row items-center gap-1.5 rounded-full px-3.5"
                  style={{ backgroundColor: activeFilter === null ? colors['primary-container'] : colors['surface-container-lowest'], borderWidth: activeFilter === null ? 0 : 2, borderColor: game.line }}
                >
                  <Text variant="label-md" style={{ color: activeFilter === null ? '#ffffff' : game['ink-muted'] }}>
                    All · {all.length}
                  </Text>
                </Pressable>
                {bySubject.map(([id, s]) => {
                  const on = activeFilter === id;
                  const c = subjects[s.key];
                  return (
                    <Pressable
                      key={id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      onPress={() => setFilter(id)}
                      className="h-9 flex-row items-center gap-1.5 rounded-full px-3.5"
                      style={{ backgroundColor: on ? c.color : colors['surface-container-lowest'], borderWidth: on ? 0 : 2, borderColor: game.line }}
                    >
                      {on ? null : <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />}
                      <Text variant="label-md" style={{ color: on ? '#ffffff' : game['ink-muted'] }}>
                        {s.name} · {s.count}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </Surface>

            <Pressable accessibilityRole="button" onPress={coach} className="h-12 flex-row items-center justify-center gap-2 rounded-2xl bg-tertiary-fixed" style={{ boxShadow: `0 3px 0 0 ${colors['tertiary-fixed-dim']}` }}>
              <Icon name="smart_toy" size={20} color={colors['on-tertiary-fixed']} />
              <Text variant="label-lg" weight="800" className="text-on-tertiary-fixed">
                {t('mistakes.coach')}
              </Text>
            </Pressable>

            <View className="gap-3.5">
              {visible.map((e) => (
                <MistakeCard key={e.mistake.key} entry={e} />
              ))}
            </View>
          </>
        )}
      </View>
    </Screen>
  );
}
