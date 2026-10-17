import { Image } from 'expo-image';
import { View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Text } from '@/components/ui/Text';
import { levelTitle } from '@/data/home';
import { rankArt } from '@/ranks';
import { Icon } from '@/components/ui/Icon';
import { colors } from '@/theme';

export interface LevelCardProps {
  level: number;
  /** XP earned inside the current level, and what the level costs. */
  xp: number;
  xpForNextLevel: number;
}

/** The student's level, its title, and how far they are from the next one. */
export function LevelCard({ level, xp, xpForNextLevel }: LevelCardProps) {
  const { title } = levelTitle(level);
  const toNext = Math.max(0, xpForNextLevel - xp);
  return (
    <Card
      lipSize={4}
      radius={20}
      className="gap-3 p-4"
    >
      <View accessible accessibilityLabel={`Level ${level}, ${title}. ${xp} of ${xpForNextLevel} XP. ${toNext} XP to level ${level + 1}.`} className="gap-3">
        <View className="flex-row items-center justify-between gap-2">
          <View className="min-w-0 flex-1 flex-row items-center gap-2">
            <View className="h-8 min-w-8 items-center justify-center rounded-lg bg-primary-container px-1.5">
              <Text variant="label-lg" weight="900" className="text-white">
                {level}
              </Text>
            </View>
            <Text variant="headline-sm" weight="800" numberOfLines={1} className="shrink">
              {title}
            </Text>
            <Image source={rankArt(level)} contentFit="contain" style={{ width: 38, height: 38, marginVertical: -4 }} accessibilityIgnoresInvertColors />
          </View>
          <View className="flex-row items-center gap-1 rounded-full bg-primary-fixed px-2.5 py-1.5">
            <Text variant="label-md" weight="800" className="text-primary">
              {`+${toNext.toLocaleString('en-US')} XP to Lvl ${level + 1}`}
            </Text>
            <Icon name="rocket_launch" size={14} color={colors.primary} />
          </View>
        </View>
        <ProgressBar value={(xp / xpForNextLevel) * 100} height={14} inset={2} gloss gradient={[colors['primary-container'], colors.primary, colors.tertiary]} />
        <View className="flex-row items-center justify-between">
          <Text variant="label-md" weight="700" className="text-on-surface-variant">
            {/* XP inside this level, not the lifetime total shown beside it on Home. */}
            {`${xp.toLocaleString('en-US')} / ${xpForNextLevel.toLocaleString('en-US')} XP this level`}
          </Text>
          <Text variant="label-md" weight="800" className="text-tertiary">
            {`Level ${level + 1} next`}
          </Text>
        </View>
      </View>
    </Card>
  );
}
