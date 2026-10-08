import { Image } from 'expo-image';
import { View, type ImageSourcePropType } from 'react-native';

import { images } from '@/assets';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Pill } from '@/components/ui/Pill';
import { Text } from '@/components/ui/Text';
import type { Hero, HeroPose } from '@/data/home';
import { colors, game } from '@/theme';

const POSES: Record<HeroPose, ImageSourcePropType> = {
  reading: images.reading,
  sleepy: images.sleepy,
  mascot: images.mascot,
  streak: images.streak,
  trophy: images.trophy,
};

export interface OllieGreetingProps {
  /** "Good morning, Emma!" */
  greeting: string;
  hero: Hero;
  level: number;
  /** The live streak: a flame badge shows on Ollie while there is one. */
  streak: number;
  /** Days until the target exam, with the exam's name, when one is set. */
  exam: { days: number; name: string } | null;
}

/**
 * Professor Ollie's speech bubble: the greeting, then one sentence that fits the student's day, with Ollie
 * posed to match and the student's level beneath him.
 */
export function OllieGreeting({ greeting, hero, level, streak, exam }: OllieGreetingProps) {
  return (
    <View className="flex-row items-start gap-3">
      <Card lipSize={4} radius={20} className="min-w-0 flex-1 gap-2 p-4">
        <View className="flex-row flex-wrap items-center gap-x-2 gap-y-1">
          <Pill
            icon="bolt"
            iconSize={14}
            iconColor={colors['on-secondary-container']}
            label={hero.badge}
            uppercase
            weight="900"
            className="gap-0.5 rounded-full bg-secondary-container px-2.5 py-1"
            textClassName="text-on-secondary-container"
          />
          <Text variant="label-md" weight="700" className="text-on-surface-variant">
            Professor Ollie
          </Text>
        </View>
        <Text variant="body-lg" weight="800" style={{ lineHeight: 25 }}>
          {`“${greeting} ${hero.message}”`}
        </Text>
        {exam ? (
          <View className="flex-row items-center gap-1.5 pt-0.5">
            <Icon name="event" size={16} color={colors.primary} />
            <Text variant="label-md" weight="800" numberOfLines={2} className="shrink text-primary">
              {`${exam.days} ${exam.days === 1 ? 'day' : 'days'} to your ${exam.name} exam`}
            </Text>
          </View>
        ) : null}
      </Card>

      <View className="items-center gap-1" style={{ width: 68 }}>
        <View>
          <View
            className="items-center justify-center rounded-full bg-surface-container-lowest"
            style={{ width: 66, height: 66, borderWidth: 3, borderColor: colors['surface-variant'], boxShadow: `0 3px 0 0 ${colors['surface-variant']}` }}
          >
            <Image source={POSES[hero.pose]} contentFit="contain" style={{ width: 52, height: 52 }} accessibilityLabel="Professor Ollie" />
          </View>
          {streak > 0 ? (
            <View
              accessibilityLabel={`${streak}-day streak`}
              className="absolute items-center justify-center rounded-full"
              style={{ right: -2, bottom: -2, width: 24, height: 24, backgroundColor: game.orange, borderWidth: 2, borderColor: colors['surface-container-lowest'] }}
            >
              <Icon name="local_fire_department" size={14} color="#ffffff" />
            </View>
          ) : null}
        </View>
        <Text variant="label-sm" weight="900" className="uppercase text-primary">
          Lvl {level}
        </Text>
      </View>
    </View>
  );
}
