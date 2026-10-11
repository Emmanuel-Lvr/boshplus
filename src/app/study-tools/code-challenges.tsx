import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { LanguageLogo } from '@/components/code/parts';
import { Chips, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { useChallengeStore } from '@/studytools/code/challengeStore';
import { CHALLENGES, LANGUAGE_NAME, LEVEL_NAME, type Challenge, type ChallengeLanguage, type ChallengeLevel } from '@/studytools/code/challenges';
import { colors } from '@/theme';

const GOOD = '#16a34a';

type Filter = 'all' | ChallengeLanguage;

/** The list of coding challenges: progress at the top, then the tasks in three levels. */
export default function CodeChallengesScreen() {
  const router = useRouter();
  useToolUsed('code');
  const solved = useChallengeStore((s) => s.solved);
  const generated = useChallengeStore((s) => s.generated);
  const [filter, setFilter] = useState<Filter>('all');

  const everything = useMemo(() => [...CHALLENGES, ...generated], [generated]);
  const shown = useMemo(() => everything.filter((c) => !c.generated && (filter === 'all' || c.language === filter)), [everything, filter]);
  const mine = useMemo(() => generated.filter((c) => filter === 'all' || c.language === filter), [generated, filter]);
  const done = everything.filter((c) => solved[c.id] !== undefined).length;
  const total = everything.length;
  const levels = ([1, 2, 3] as ChallengeLevel[]).map((level) => ({ level, items: shown.filter((c) => c.level === level) })).filter((g) => g.items.length > 0);

  const options: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'python', label: 'Python' },
    { id: 'javascript', label: 'JavaScript' },
    { id: 'cpp', label: 'C++' },
    { id: 'sql', label: 'SQL' },
  ];

  const open = (c: Challenge) => {
    haptic.tap();
    router.push({ pathname: '/study-tools/code-challenge', params: { id: c.id } });
  };

  return (
    <ToolScreen title="Coding challenges" subtitle="Write it, check it, solve it" tool="code" fallback="/study-tools/code">
      <View className="gap-space-lg px-gutter pb-space-xl">
        {/* Progress, with Professor Ollie */}
        <View className="flex-row items-center gap-space-sm rounded-3xl p-space-md" style={{ backgroundColor: colors['primary-container'], boxShadow: `0 4px 0 0 ${colors.primary}` }}>
          <View className="min-w-0 flex-1 gap-1.5">
            <Text variant="label-sm" weight="900" className="uppercase tracking-widest" style={{ color: 'rgba(255,255,255,0.8)' }}>
              Your progress
            </Text>
            <Text variant="headline-md" weight="900" style={{ color: colors['on-primary'] }}>
              {done} of {total} solved
            </Text>
            <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: total, now: done }} className="h-2.5 overflow-hidden rounded-full" style={{ backgroundColor: 'rgba(255,255,255,0.25)' }}>
              <View style={{ width: `${total === 0 ? 0 : Math.round((done / total) * 100)}%`, height: '100%', borderRadius: 999, backgroundColor: '#ffffff' }} />
            </View>
            <Text variant="body-sm" style={{ color: 'rgba(255,255,255,0.85)' }}>
              {done === 0 ? 'Start with a Level 1. Each one is a small task.' : done === total ? 'You solved them all. Well done!' : 'Pick the next one. Ollie is cheering for you.'}
            </Text>
          </View>
          <Image source={images.tutor} contentFit="contain" style={{ width: 72, height: 86 }} accessibilityLabel="Professor Ollie" />
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ask Ollie for a new challenge"
          onPress={() => {
            haptic.tap();
            router.push('/study-tools/code-challenge-new');
          }}
          className="flex-row items-center gap-space-sm rounded-3xl bg-surface-container-lowest p-3"
          style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}
        >
          <View className="items-center justify-center rounded-2xl" style={{ width: 44, height: 44, backgroundColor: colors['tertiary-fixed'] }}>
            <Icon name="auto_awesome" size={24} color={colors.tertiary} />
          </View>
          <View className="min-w-0 flex-1">
            <Text variant="body-lg" weight="900" style={{ fontSize: 15, lineHeight: 20 }}>
              Ask for a new challenge
            </Text>
            <Text variant="label-md" className="text-on-surface-variant" numberOfLines={1}>
              Ollie writes one, and checks it, just for you
            </Text>
          </View>
          <Icon name="chevron_right" size={22} color={colors['on-surface-variant']} />
        </Pressable>

        <Chips options={options} value={filter} onChange={setFilter} label="Challenge language" />

        {mine.length > 0 ? (
          <View className="gap-space-sm">
            <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant" accessibilityRole="header">
              Made for you
            </Text>
            {mine.map((c) => (
              <ChallengeRow key={c.id} challenge={c} solved={solved[c.id] !== undefined} onOpen={open} />
            ))}
          </View>
        ) : null}

        {levels.map((group) => (
          <View key={group.level} className="gap-space-sm">
            <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant" accessibilityRole="header">
              Level {group.level} · {LEVEL_NAME[group.level]}
            </Text>
            {group.items.map((c) => (
              <ChallengeRow key={c.id} challenge={c} solved={solved[c.id] !== undefined} onOpen={open} />
            ))}
          </View>
        ))}
      </View>
    </ToolScreen>
  );
}

function ChallengeRow({ challenge: c, solved, onOpen }: { challenge: Challenge; solved: boolean; onOpen: (c: Challenge) => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${c.title}, ${LANGUAGE_NAME[c.language]}, ${solved ? 'solved' : 'not solved yet'}`}
      onPress={() => onOpen(c)}
      className="flex-row items-center gap-space-sm rounded-3xl bg-surface-container-lowest p-3"
      style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}
    >
      <LanguageLogo language={c.language} size={40} />
      <View className="min-w-0 flex-1">
        <Text variant="body-lg" weight="800" numberOfLines={1} style={{ fontSize: 15, lineHeight: 20 }}>
          {c.title}
        </Text>
        <Text variant="label-md" className="text-on-surface-variant" numberOfLines={1}>
          {c.topic} · {c.tests.length} tests
        </Text>
      </View>
      {solved ? <Icon name="check_circle" size={24} color={GOOD} /> : <Icon name="chevron_right" size={22} color={colors['on-surface-variant']} />}
    </Pressable>
  );
}
