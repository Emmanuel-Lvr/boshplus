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
import { canArrange, splitAnswer } from '@/studytools/code/arrange';
import { useChallengeStore } from '@/studytools/code/challengeStore';
import { CHALLENGES, LANGUAGE_NAME, type Challenge, type ChallengeLanguage } from '@/studytools/code/challenges';
import { colors } from '@/theme';

const GOOD = '#16a34a';

type Filter = 'all' | Exclude<ChallengeLanguage, 'sql'>;

/** The list of "arrange the lines" puzzles: one for each challenge whose answer has a few lines. */
export default function ArrangeListScreen() {
  const router = useRouter();
  useToolUsed('code');
  const arranged = useChallengeStore((s) => s.arranged);
  const generated = useChallengeStore((s) => s.generated);
  const [filter, setFilter] = useState<Filter>('all');

  const all = useMemo(() => [...CHALLENGES, ...generated].filter(canArrange), [generated]);
  const shown = useMemo(() => all.filter((c) => filter === 'all' || c.language === filter), [all, filter]);
  const done = all.filter((c) => arranged[c.id] !== undefined).length;

  const options: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'python', label: 'Python' },
    { id: 'javascript', label: 'JavaScript' },
    { id: 'cpp', label: 'C++' },
  ];

  const open = (c: Challenge) => {
    haptic.tap();
    router.push({ pathname: '/study-tools/code-arrange-play', params: { id: c.id } });
  };

  return (
    <ToolScreen title="Arrange the lines" subtitle="Put the code in the right order" tool="code" fallback="/study-tools/code-challenges">
      <View className="gap-space-lg px-gutter pb-space-xl">
        <View className="flex-row items-center gap-space-sm rounded-3xl p-space-md" style={{ backgroundColor: colors['tertiary-fixed'], boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
          <View className="min-w-0 flex-1 gap-1">
            <Text variant="label-sm" weight="900" className="uppercase tracking-widest" style={{ color: colors['on-tertiary-fixed'] }}>
              Your progress
            </Text>
            <Text variant="headline-md" weight="900" style={{ color: colors['on-tertiary-fixed'] }}>
              {done} of {all.length} in order
            </Text>
            <Text variant="body-sm" style={{ color: colors['on-tertiary-fixed'] }}>
              The lines are mixed up. Tap them in the order the program runs. No typing.
            </Text>
          </View>
          <Image source={images.reading} contentFit="contain" style={{ width: 72, height: 86 }} accessibilityLabel="Ollie reading" />
        </View>

        <Chips options={options} value={filter} onChange={setFilter} label="Puzzle language" />

        <View className="gap-space-sm">
          {shown.map((c) => {
            const isDone = arranged[c.id] !== undefined;
            return (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                accessibilityLabel={`${c.title}, ${LANGUAGE_NAME[c.language]}, ${isDone ? 'in order' : 'not done yet'}`}
                onPress={() => open(c)}
                className="flex-row items-center gap-space-sm rounded-3xl bg-surface-container-lowest p-3"
                style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}
              >
                <LanguageLogo language={c.language} size={40} />
                <View className="min-w-0 flex-1">
                  <Text variant="body-lg" weight="800" numberOfLines={1} style={{ fontSize: 15, lineHeight: 20 }}>
                    {c.title}
                  </Text>
                  <Text variant="label-md" className="text-on-surface-variant" numberOfLines={1}>
                    {splitAnswer(c.solution).lines.length} lines · {c.topic}
                  </Text>
                </View>
                {isDone ? <Icon name="check_circle" size={24} color={GOOD} /> : <Icon name="chevron_right" size={22} color={colors['on-surface-variant']} />}
              </Pressable>
            );
          })}
        </View>
      </View>
    </ToolScreen>
  );
}
