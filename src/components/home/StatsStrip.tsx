import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { PressScale } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { levelTitle, streakNote } from '@/data/home';
import { useT, type StringKey } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { rankArt } from '@/ranks';
import { colors, game, liftOnDark } from '@/theme';

export interface StatsStripProps {
  streak: number;
  activeToday: boolean;
  totalXp: number;
  xpToday: number;
  level: number;
  /** XP earned inside the current level, and what the level costs. */
  xp: number;
  xpForNextLevel: number;
}

const fmt = (n: number) => n.toLocaleString('en-US');

/** The student's streak, XP and level in one row: the only place Home shows them. It opens the Profile. */
export function StatsStrip({ streak, activeToday, totalXp, xpToday, level, xp, xpForNextLevel }: StatsStripProps) {
  const router = useRouter();
  const t = useT();
  const title = t(`rank.${levelTitle(level).title}` as StringKey);
  const toNext = Math.max(0, xpForNextLevel - xp);
  const pct = xpForNextLevel > 0 ? Math.min(100, (xp / xpForNextLevel) * 100) : 0;
  const divider = { borderLeftWidth: 1.5, borderRightWidth: 1.5, borderColor: colors['surface-variant'] };

  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={t('home.streakA11y', { streak, xp: fmt(totalXp), today: fmt(xpToday), level, title, toNext: fmt(toNext), next: level + 1 })}
      onPressIn={() => haptic.tap()}
      onPress={() => router.navigate('/(tabs)/profile')}
      scaleTo={0.98}
    >
      <Card radius={20} className="flex-row py-3">
        <View className="flex-1 items-center gap-0.5 px-1.5">
          <View className="flex-row items-center gap-1">
            <Icon name="local_fire_department" size={22} color={game.orange} />
            <Text variant="stats-counter" weight="900">
              {streak}
            </Text>
          </View>
          <Text variant="label-sm" weight="800" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} className="uppercase" style={{ color: liftOnDark('#C25E00', 0.45), letterSpacing: 0.5 }}>
            {streakNote(streak, activeToday, t)}
          </Text>
        </View>

        <View className="flex-1 items-center gap-0.5 px-1.5" style={divider}>
          <View className="flex-row items-center gap-1">
            <Icon name="bolt" size={22} color={colors.secondary} />
            <Text variant="stats-counter" weight="900" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {fmt(totalXp)}
            </Text>
          </View>
          <Text variant="label-sm" weight="800" numberOfLines={1} className="uppercase text-secondary" style={{ letterSpacing: 0.5 }}>
            {t('home.xpToday', { n: fmt(xpToday) })}
          </Text>
        </View>

        <View className="flex-1 items-center gap-1 px-2.5">
          <View className="flex-row items-center gap-1">
            <Image source={rankArt(level)} contentFit="contain" style={{ width: 24, height: 24 }} accessibilityIgnoresInvertColors />
            <Text variant="body-md" weight="900">{t('home.level', { n: level })}</Text>
          </View>
          <View className="h-1.5 w-full overflow-hidden rounded-full bg-primary-fixed">
            <View className="h-full rounded-full bg-primary-container" style={{ width: `${pct}%` }} />
          </View>
          <Text variant="label-sm" weight="800" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} className="text-on-surface-variant" style={{ letterSpacing: 0 }}>
            {t('home.toNextLevel', { n: fmt(toNext), next: level + 1 })}
          </Text>
        </View>
      </Card>
    </PressScale>
  );
}
