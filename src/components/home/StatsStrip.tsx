import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Float, PressScale } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { levelTitle, streakNote } from '@/data/home';
import { useT, type StringKey } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { rankArt } from '@/ranks';
import { colors, game, liftOnDark } from '@/theme';
import { flameCount, type FlameDay } from '@/lib/home-week';
import { useSettingsStore } from '@/store/settings';

export interface StatsStripProps {
  streak: number;
  activeToday: boolean;
  totalXp: number;
  xpToday: number;
  level: number;
  /** XP earned inside the current level, and what the level costs. */
  xp: number;
  xpForNextLevel: number;
  /** The seven days of this week, Monday first (see `weekFlames`). Without it the card shows only the three numbers. */
  week?: FlameDay[];
}

const fmt = (n: number) => n.toLocaleString('en-US');

/** The student's streak, XP and level in one row: the only place Home shows them. It opens the Profile. */
export function StatsStrip({ streak, activeToday, totalXp, xpToday, level, xp, xpForNextLevel, week }: StatsStripProps) {
  const language = useSettingsStore((s) => s.language);
  const letters = language === 'fr' ? ['L', 'M', 'M', 'J', 'V', 'S', 'D'] : ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const flames = week ? flameCount(week) : 0;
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
      <Card radius={20} className="gap-3 py-3">
        <View className="flex-row">
        <View className="flex-1 items-center gap-0.5 px-1.5">
          <View className="flex-row items-center gap-1">
            <Float amplitude={0} tilt={7} duration={1500}>
              <Icon name="local_fire_department" size={22} color={game.orange} />
            </Float>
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
        </View>
        {week ? (
          <View className="gap-2 border-t-[1.5px] border-surface-variant px-3.5 pt-3">
            <Text variant="label-md" weight="800" className="text-on-surface-variant">
              {flames === 0 ? t('home.week.none') : flames === 1 ? t('home.week.flame1') : t('home.week.flames', { n: flames })}
            </Text>
            <View className="flex-row justify-between">
              {week.map((d, i) => (
                <View key={d.day} className="items-center gap-1">
                  <View
                    className="h-[34px] w-[34px] items-center justify-center rounded-full"
                    style={
                      d.state === 'done'
                        ? { backgroundColor: 'rgba(255,143,31,0.18)' }
                        : d.state === 'frozen'
                          ? { backgroundColor: colors['tertiary-fixed'] }
                          : d.state === 'today'
                            ? { backgroundColor: colors['surface-container-lowest'], borderWidth: 2, borderColor: colors.primary }
                            : { backgroundColor: d.state === 'future' ? colors['surface-container-low'] : colors['surface-container'] }
                    }
                  >
                    {d.state === 'done' ? <Icon name="local_fire_department" size={20} color={game.orange} /> : null}
                    {d.state === 'frozen' ? <Icon name="ac_unit" size={18} color={colors.tertiary} /> : null}
                  </View>
                  <Text variant="label-sm" weight="800" style={{ color: d.state === 'today' ? colors.primary : colors['on-surface-variant'] }}>
                    {letters[i]}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </Card>
    </PressScale>
  );
}
