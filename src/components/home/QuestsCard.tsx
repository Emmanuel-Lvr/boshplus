import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Text } from '@/components/ui/Text';
import { secondsUntilMidnight } from '@/data/home';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';

import { FillIcon } from './FillIcon';
import { Pop } from './HomeFx';
import { HOME, hp } from './palette';

/** One of today's quests as Home draws it: a lesson, the questions, or the minutes of study. */
export interface Quest {
  id: 'lesson' | 'questions' | 'minutes';
  icon: string;
  title: string;
  /** The line under an open quest. */
  detail: string;
  /** What finishing it came to, at the right of a done row ("8 correct", "24 min"). */
  doneNote: string;
  done: boolean;
  /** For a counted quest (the minutes): how far along it is. */
  current?: number;
  total?: number;
}

/** "9 h" or "45 min" until midnight, refreshed every minute. */
export function useTimeLeft(): string {
  const [seconds, setSeconds] = useState(secondsUntilMidnight());
  useEffect(() => {
    const id = setInterval(() => setSeconds(secondsUntilMidnight()), 60_000);
    return () => clearInterval(id);
  }, []);
  const h = Math.floor(seconds / 3600);
  return h > 0 ? `${h} h` : `${Math.max(1, Math.floor(seconds / 60))} min`;
}

function Chip({ label, bg, fg }: { label: string; bg: string; fg: string }) {
  return (
    <View style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: bg }}>
      <Text variant="label-sm" weight="900" numberOfLines={1} style={{ fontSize: 11, lineHeight: 14, letterSpacing: 0.66, color: fg, textTransform: 'uppercase' }}>
        {label}
      </Text>
    </View>
  );
}

function QuestRow({ quest, onPress }: { quest: Quest; onPress?: () => void }) {
  const t = useT();
  const p = hp();
  const counted = quest.total !== undefined && quest.total > 1;
  const label = `${quest.title}. ${quest.done ? t('quest.done') : counted ? t('quest.countDone', { current: quest.current ?? 0, total: quest.total ?? 0 }) : t('quest.notDone')}. ${quest.done ? quest.doneNote : quest.detail}`;
  const row = (
    <View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      {quest.done ? (
        <Pop delay={500}>
          <ArtIcon name="quest-done" size={44} />
        </Pop>
      ) : (
        // Each quest's own picture: a book for the lesson, a rocket for the questions, a stopwatch for the minutes.
        <ArtIcon name={`quest-${quest.id}`} size={44} />
      )}
      <View style={{ minWidth: 0, flex: 1, gap: counted && !quest.done ? 5 : 1 }}>
        <Text variant="body-md" weight="800" numberOfLines={1} style={{ fontSize: 15, lineHeight: 20, color: quest.done ? p.sub : p.text }}>
          {quest.title}
        </Text>
        {counted && !quest.done ? (
          <ProgressBar value={((quest.current ?? 0) / (quest.total ?? 1)) * 100} height={6} trackColor={p.track} color={HOME.blue} />
        ) : (
          <Text variant="label-md" weight="700" numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: p.sub }}>
            {quest.done ? quest.doneNote : quest.detail}
          </Text>
        )}
      </View>
      {quest.done ? (
        <Chip label={t('hx.quest.done')} bg={p.mintBg} fg={p.mintInk} />
      ) : (
        <Chip label={counted ? `${quest.current ?? 0} / ${quest.total}` : t('hx.quest.start')} bg={p.blueTint} fg={p.onBlueTint} />
      )}
    </View>
  );
  return !quest.done && onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPressIn={() => haptic.tap()} onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      {row}
    </Pressable>
  ) : (
    <View accessible accessibilityLabel={label}>
      {row}
    </View>
  );
}

/** A done quest once the whole day is done: one compact line each. */
function DoneRow({ quest, index }: { quest: Quest; index: number }) {
  const p = hp();
  return (
    <View accessible accessibilityLabel={`${quest.title}. ${quest.doneNote}`} style={{ minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Pop delay={500 + index * 100}>
        <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: p.mintBg, alignItems: 'center', justifyContent: 'center' }}>
          <FillIcon name="check_circle" size={20} color={p.mintInk} />
        </View>
      </Pop>
      <Text variant="body-md" weight="800" numberOfLines={1} style={{ minWidth: 0, flex: 1, fontSize: 15, lineHeight: 20, color: p.sub }}>
        {quest.title}
      </Text>
      <Text variant="label-md" weight="800" numberOfLines={1} style={{ maxWidth: '45%', fontSize: 12, lineHeight: 16, color: p.mintInk }}>
        {quest.doneNote}
      </Text>
    </View>
  );
}

/** "Today’s Quests": what is done, a bar of one segment per quest, today's XP, and the quests themselves. */
export function QuestsCard({ quests, xpToday, onQuest }: { quests: Quest[]; xpToday: number; onQuest: (id: Quest['id']) => void }) {
  const t = useT();
  const p = hp();
  const left = useTimeLeft();
  const done = quests.filter((q) => q.done).length;
  const all = quests.length > 0 && done === quests.length;
  return (
    <View style={{ borderRadius: 24, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, boxShadow: `0 4px 0 0 ${p.line}`, padding: 16, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <View style={{ minWidth: 0, flexShrink: 1, gap: 2 }}>
          <Text variant="headline-sm" weight="800" accessibilityRole="header" style={{ fontSize: 18, lineHeight: 24, color: p.text }}>
            {t('hx.quests.title')}
          </Text>
          <Text variant="label-md" weight="700" style={{ fontSize: 13, lineHeight: 16, color: p.sub }}>
            {all ? t('hx.quests.allDone', { done, total: quests.length, time: left }) : t('hx.quests.line', { done, total: quests.length, time: left })}
          </Text>
        </View>
        <View accessible accessibilityLabel={t('hx.quests.xpA11y', { n: xpToday })} style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 6, paddingLeft: 6, paddingRight: 10, borderRadius: 999, backgroundColor: HOME.gold }}>
          <Icon name="bolt" size={16} color={HOME.onGold} />
          <Text variant="label-md" weight="900" style={{ fontSize: 13, lineHeight: 16, color: HOME.onGold }}>{`+${xpToday.toLocaleString('en-US')} XP`}</Text>
        </View>
      </View>
      <View accessible accessibilityLabel={t('hx.quests.barA11y', { done, total: quests.length })} style={{ flexDirection: 'row', gap: 6 }}>
        {quests.map((q) => (
          <View key={q.id} style={{ flex: 1, height: 8, borderRadius: 999, backgroundColor: q.done ? HOME.mint : p.track }} />
        ))}
      </View>
      {all ? (
        <View style={{ gap: 4 }}>
          {quests.map((q, i) => (
            <DoneRow key={q.id} quest={q} index={i} />
          ))}
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          {quests.map((q) => (
            <QuestRow key={q.id} quest={q} onPress={() => onQuest(q.id)} />
          ))}
        </View>
      )}
    </View>
  );
}

/** Once the day is done, the boss quiz waits as a bonus round. */
export function BonusRow({ xp, onPress }: { xp: number; onPress: () => void }) {
  const t = useT();
  const p = hp();
  const left = useTimeLeft();
  const title = t('hx.bonus.title', { xp });
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${t('hx.bonus.tag', { time: left })}. ${title}`} onPressIn={() => haptic.tap()} onPress={onPress}>
      {({ pressed }) => (
        <View style={{ minHeight: 64, borderRadius: 18, backgroundColor: p.tertBg, borderWidth: 1.5, borderColor: p.tertLine, boxShadow: pressed ? 'none' : `0 4px 0 0 ${p.tertLine}`, transform: [{ translateY: pressed ? 4 : 0 }], paddingVertical: 10, paddingLeft: 12, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Image source={images.boss} contentFit="contain" style={{ width: 40, height: 40 }} accessibilityIgnoresInvertColors />
          <View style={{ minWidth: 0, flex: 1 }}>
            <Text variant="label-sm" weight="800" numberOfLines={1} style={{ fontSize: 11, lineHeight: 14, letterSpacing: 0.88, color: p.tertiary, textTransform: 'uppercase' }}>
              {t('hx.bonus.tag', { time: left })}
            </Text>
            <Text variant="body-md" weight="800" style={{ fontSize: 15, lineHeight: 20, color: p.onTert }}>
              {title}
            </Text>
          </View>
          <Icon name="chevron_right" size={22} color={p.tertiary} />
        </View>
      )}
    </Pressable>
  );
}
