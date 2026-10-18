import { Redirect, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Text } from '@/components/ui/Text';
import { findUnit } from '@/content';
import { useAudioQueue } from '@/hooks/use-audio-queue';
import { useT } from '@/i18n';
import { buildQueue, queueProgress, SLEEP_CHOICES } from '@/lib/audio-queue';
import { useAcademicPath } from '@/store/academic';
import { useUserStore } from '@/store/user';
import { colors, shadowSm } from '@/theme';

function Control({ icon, label, onPress, big = false }: { icon: string; label: string; onPress: () => void; big?: boolean }) {
  const size = big ? 72 : 52;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} className="items-center justify-center rounded-full" style={{ width: size, height: size, backgroundColor: big ? colors.primary : colors['surface-container'] }}>
      <Icon name={icon} size={big ? 38 : 26} color={big ? colors['on-primary'] : colors['on-surface']} />
    </Pressable>
  );
}

/** Listen to a whole unit: its lessons are read one after the other, so a student can study while walking or resting their eyes. */
export default function AudioScreen() {
  const t = useT();
  const { unit: unitId } = useLocalSearchParams<{ unit?: string }>();
  const path = useAcademicPath();
  const found = findUnit(path, unitId);
  const done = useUserStore((s) => s.lessonsDone);
  const queue = useMemo(() => (found ? buildQueue(found.unit.lessons) : []), [found]);
  const audio = useAudioQueue(queue);
  const [sleepChoice, setSleepChoice] = useState<number>(0);

  if (!found || queue.length === 0) return <Redirect href="/learn" />;
  const current = queue[audio.pos.item];
  const percent = queueProgress(queue, audio.pos);

  return (
    <Screen tabBar={false} headerPadding={8} header={<FlowHeader title={t('audio.title')} />} bottomPad={32}>
      <View className="gap-space-md px-space-md pt-space-md">
        <View className="items-center gap-space-sm rounded-3xl bg-surface-container-lowest p-space-lg" style={{ boxShadow: shadowSm }}>
          <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-primary" numberOfLines={1}>
            {found.unit.title}
          </Text>
          <Text variant="headline-md" className="text-center">
            {current.title}
          </Text>
          <Text variant="body-sm" className="text-on-surface-variant">
            {t('audio.lessonOf', { n: audio.pos.item + 1, total: queue.length })}
            {audio.state === 'loading' ? ` · ${t('audio.loading')}` : ''}
          </Text>
          <View className="w-full pt-1">
            <ProgressBar value={percent} height={8} />
          </View>
          <View className="flex-row items-center gap-space-md pt-space-sm">
            <Control icon="skip_previous" label={t('audio.previous')} onPress={audio.skipBack} />
            <Control big icon={audio.playing ? 'pause' : 'play_arrow'} label={audio.playing ? t('audio.pause') : t('audio.play')} onPress={audio.toggle} />
            <Control icon="skip_next" label={t('audio.next')} onPress={audio.skipNext} />
          </View>
        </View>

        <View className="gap-1.5">
          <Text variant="label-sm" weight="800" className="px-1 uppercase tracking-wider text-on-surface-variant">
            {t('audio.sleep')}
          </Text>
          <View className="flex-row gap-2">
            {SLEEP_CHOICES.map((m) => {
              const on = sleepChoice === m;
              return (
                <Pressable
                  key={m}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => {
                    setSleepChoice(m);
                    audio.setSleepMinutes(m);
                  }}
                  className="h-9 flex-1 items-center justify-center rounded-full"
                  style={{ backgroundColor: on ? colors.primary : colors['surface-container'] }}
                >
                  <Text variant="label-md" weight="800" style={{ color: on ? colors['on-primary'] : colors['on-surface'] }}>
                    {m === 0 ? t('audio.off') : `${m} min`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View className="overflow-hidden rounded-2xl bg-surface-container-lowest" style={{ boxShadow: shadowSm }}>
          {queue.map((q, i) => {
            const now = i === audio.pos.item;
            return (
              <Pressable key={q.id} accessibilityRole="button" accessibilityLabel={`${q.title}. ${q.minutes} min`} accessibilityState={{ selected: now }} onPress={() => audio.jumpTo(i)} className="flex-row items-center gap-3 px-4 py-3" style={i > 0 ? { borderTopWidth: 1, borderTopColor: `${colors['outline-variant']}66` } : undefined}>
                <Icon name={now && audio.playing ? 'volume_up' : done.includes(q.id) ? 'check_circle' : 'play_circle'} size={22} color={now ? colors.primary : colors['on-surface-variant']} />
                <Text variant="body-md" weight={now ? '800' : '600'} numberOfLines={2} className="flex-1" style={{ color: now ? colors.primary : colors['on-surface'] }}>
                  {q.title}
                </Text>
                <Text variant="label-sm" className="text-on-surface-variant">
                  {q.minutes} min
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </Screen>
  );
}
