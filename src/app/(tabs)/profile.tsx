import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Defs, Path, Pattern, Rect } from 'react-native-svg';

import { images } from '@/assets';
import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Pulse } from '@/components/ui/motion';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Surface } from '@/components/ui/Surface';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { badges, mastery, profile, stats, weekActivity } from '@/data/profile';
import { useUserStore } from '@/store/user';
import { colors } from '@/theme';

const CHART_MAX = 112;

function HatchedBar({ height }: { height: number }) {
  return (
    <View style={{ width: '100%', height, borderTopLeftRadius: 8, borderTopRightRadius: 8, overflow: 'hidden', opacity: 0.6, backgroundColor: colors['surface-container-low'] }}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id="hatch" width={11.3} height={11.3} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <Path d="M 0 0 L 0 11.3" stroke="rgba(117,118,136,0.2)" strokeWidth={4} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#hatch)" />
      </Svg>
    </View>
  );
}

function WeeklyChart() {
  const [tip, setTip] = useState(weekActivity.initialTip);
  return (
    <Surface className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
      <View className="flex-row items-center justify-between">
        <View>
          <Text variant="headline-sm">Weekly Study Activity</Text>
          <Text variant="body-sm" className="text-on-surface-variant">
            XP earned over the last 7 days
          </Text>
        </View>
        <View className="rounded-md bg-surface-container px-2 py-1">
          <Text variant="stats-counter" className="text-primary" style={{ fontSize: 12, lineHeight: 16 }}>
            {weekActivity.total}
          </Text>
        </View>
      </View>
      <View className="self-center rounded-full bg-on-background px-3 py-1" style={{ boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
        <Text variant="label-sm" className="text-on-primary">
          {tip}
        </Text>
      </View>
      <View className="flex-row items-end gap-2 pt-2" style={{ height: 160 }}>
        {weekActivity.days.map((d) => {
          const h = (d.pct / 100) * CHART_MAX;
          return (
            <Pressable key={d.key} accessibilityRole="button" accessibilityLabel={d.tip} onPress={() => setTip(d.tip)} className="flex-1 items-center justify-end gap-2" style={{ height: '100%' }}>
              {d.today ? (
                <View
                  className="w-full items-center rounded-t-lg bg-primary-container pt-1"
                  style={{ height: h, boxShadow: '0 0 12px rgba(61,90,254,0.45)' }}
                >
                  <Pulse>
                    <View className="h-1.5 w-1.5 rounded-full bg-secondary-container" />
                  </Pulse>
                </View>
              ) : d.future ? (
                <HatchedBar height={h} />
              ) : (
                <View className="w-full rounded-t-lg bg-surface-container-high" style={{ height: h }} />
              )}
              <Text
                variant="label-sm"
                weight={d.today ? '900' : undefined}
                style={{ color: d.today ? colors['primary-container'] : d.future ? colors.outline : colors['on-surface-variant'] }}
              >
                {d.key}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </Surface>
  );
}

export default function ProfileScreen() {
  const router = useRouter();
  const { streak, level } = useUserStore();
  const levelPct = (profile.xp / profile.xpForNext) * 100;

  return (
    <Screen header={<AppHeader streak={streak} level={level} />} bottomPad={24}>
      <View className="gap-space-md px-gutter pb-space-lg">
        {/* Profile card */}
        <Surface className="gap-space-sm overflow-hidden rounded-xl bg-surface-container-lowest p-space-md">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-space-sm">
              <View>
                <View className="h-12 w-12 overflow-hidden rounded-full bg-primary-fixed">
                  <Image source={images.progressStudent} contentFit="cover" style={{ width: '100%', height: '100%' }} />
                </View>
                <View
                  className="absolute bottom-0 right-0 h-3.5 w-3.5 items-center justify-center rounded-full bg-secondary-container"
                  style={{ boxShadow: `0 0 0 2px ${colors['surface-container-lowest']}` }}
                >
                  <Icon name="bolt" size={10} color={colors['on-secondary-container']} />
                </View>
              </View>
              <View>
                <View className="flex-row items-center gap-1.5">
                  <Text variant="headline-sm">{profile.name}</Text>
                  <View className="rounded-full bg-surface-container px-2 py-0.5">
                    <Text variant="label-sm" weight="700" className="text-primary">
                      Lv {profile.level}
                    </Text>
                  </View>
                </View>
                <Text variant="body-sm" className="text-on-surface-variant">
                  {profile.totalXp}
                </Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/premium')}
              className="rounded-full bg-secondary-container px-2.5 py-1"
              style={{ boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}
            >
              <Text variant="label-sm" weight="900" className="tracking-wide text-on-secondary-container">
                Free Plan · Upgrade
              </Text>
            </Pressable>
          </View>

          <View className="flex-row items-center justify-between rounded-lg bg-surface-container-low px-3 py-2">
            <View className="flex-1 flex-row items-center gap-2">
              <View className="h-7 w-7 items-center justify-center rounded-full bg-secondary/15">
                <Icon name="local_fire_department" size={18} color={colors.secondary} />
              </View>
              <Text variant="label-md" weight="700" className="flex-1">
                {profile.streakLine}
              </Text>
            </View>
            <Icon name="check_circle" size={18} color={colors.secondary} />
          </View>

          <View className="gap-1.5 pt-1">
            <View className="flex-row items-center justify-between">
              <Text variant="label-sm" className="text-on-surface-variant">
                {profile.xp.toLocaleString('en-US')} / {profile.xpForNext.toLocaleString('en-US')} XP
              </Text>
              <Text variant="label-sm" weight="700" className="text-primary">
                {profile.xpForNext - profile.xp} XP to Level {profile.level + 1}
              </Text>
            </View>
            <ProgressBar value={levelPct} height={12} gloss />
          </View>
        </Surface>

        <WeeklyChart />

        {/* Stats grid */}
        <View className="flex-row flex-wrap gap-space-sm">
          {stats.map((s) => (
            <View key={s.label} style={{ width: '48.5%' }}>
              <Surface className="justify-between rounded-xl bg-surface-container-lowest p-space-md" style={{ minHeight: 138 }}>
                <View className="mb-2 h-9 w-9 items-center justify-center rounded-lg bg-surface-container">
                  <Icon name={s.icon} size={20} color={s.color} />
                </View>
                <View>
                  <Text variant="display-hero" weight="900" style={{ fontSize: s.valueSize, lineHeight: 32, letterSpacing: 0 }}>
                    {s.value}
                  </Text>
                  <Text variant="label-md" className="mt-0.5">
                    {s.label}
                  </Text>
                  <Text variant="label-sm" weight="700" className="mt-1" style={{ color: s.subColor, letterSpacing: 0 }}>
                    {s.sub}
                  </Text>
                </View>
              </Surface>
            </View>
          ))}
        </View>

        {/* Subject mastery */}
        <Surface className="gap-space-md rounded-xl bg-surface-container-lowest p-space-md">
          <View>
            <Text variant="headline-sm">Subject Mastery & Performance</Text>
            <Text variant="body-sm" className="text-on-surface-variant">
              Curriculum readiness across enrolled subjects
            </Text>
          </View>
          <View className="gap-space-md">
            {mastery.map((m) => (
              <View key={m.name} className="gap-1.5">
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-2">
                    <Text variant="label-lg">{m.name}</Text>
                    <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: m.weak ? colors['error-container'] : colors['surface-container'] }}>
                      <Text variant="label-sm" weight={m.weak ? '700' : undefined} style={{ color: m.weak ? colors.error : colors['on-surface-variant'] }}>
                        {m.badge}
                      </Text>
                    </View>
                  </View>
                  <Text variant="label-md" weight="900" style={{ color: m.weak ? colors.error : colors['on-surface'] }}>
                    {m.quiz}
                  </Text>
                </View>
                <ProgressBar value={m.pct} height={10} color={m.fill} />
                <View className="flex-row items-center justify-between">
                  <Text variant="body-sm" className="text-on-surface-variant">
                    {m.detailLeft}
                  </Text>
                  <Text variant="body-sm" weight="700" style={{ color: m.weak ? colors.error : colors['on-surface'] }}>
                    {m.detailRight}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </Surface>

        {/* Badges */}
        <Surface className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
          <View className="flex-row items-center justify-between">
            <Text variant="headline-sm">Recent Badges</Text>
            <Text variant="label-md" weight="700" className="text-primary">
              View All (14) →
            </Text>
          </View>
          <View className="flex-row gap-2 pt-1">
            {badges.map((b) => (
              <View key={b.label} className="flex-1 items-center gap-1" style={{ opacity: b.locked ? 0.75 : 1 }}>
                <View className="h-14 w-14 items-center justify-center rounded-2xl" style={{ backgroundColor: b.bg, boxShadow: `0 3px 0 0 ${b.edge}` }}>
                  <Icon name={b.icon} size={26} color={b.fg} />
                </View>
                <Text variant="label-sm" weight="700" className="mt-1 text-center" style={{ lineHeight: 14, color: b.locked ? colors.outline : colors['on-surface'] }}>
                  {b.label}
                </Text>
                <Text variant="label-sm" weight="900" style={{ fontSize: 10, color: b.statusColor }}>
                  {b.status}
                </Text>
              </View>
            ))}
          </View>
        </Surface>

        <View className="pt-1">
          <TactileButton
            label="Generate AI Study Plan (+25 XP)"
            bgColor={colors['tertiary-container']}
            edgeColor={colors.tertiary}
            radius={12}
            labelWeight="800"
            leadingIcon="neurology"
            trailingIcon="arrow_forward"
            onPress={() => router.push('/tutor')}
          />
        </View>
      </View>
    </Screen>
  );
}
