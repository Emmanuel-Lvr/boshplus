import { Image, type ImageProps } from 'expo-image';
import { View } from 'react-native';

import { images } from '@/assets';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Pill } from '@/components/ui/Pill';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import type { Hero, HeroPose, NextStep } from '@/data/home';
import { useT, type StringKey } from '@/i18n';
import { colors } from '@/theme';

const POSES: Record<HeroPose, ImageProps['source']> = {
  reading: images.reading,
  sleepy: images.sleepy,
  mascot: images.mascot,
  streak: images.streak,
  trophy: images.trophy,
};

const POSE_LABELS: Record<HeroPose, StringKey> = {
  reading: 'hero.pose.reading',
  sleepy: 'hero.pose.sleepy',
  mascot: 'hero.pose.mascot',
  streak: 'hero.pose.streak',
  trophy: 'hero.pose.trophy',
};

export interface UpNextCardProps {
  /** What Ollie says about the student's day, and the pose he takes. */
  hero: Hero;
  step: NextStep;
  onPress: () => void;
}

/** The top of Home: Ollie says why, the card says what to do next, and one button starts it. */
export function UpNextCard({ hero, step, onPress }: UpNextCardProps) {
  const t = useT();
  return (
    <Card radius={24} lip={colors['surface-container-highest']} soft="0 12px 24px rgba(24,60,230,0.06)" className="gap-3.5 p-space-md">
      <View className="flex-row items-start gap-3">
        <View className="h-[60px] w-[60px] items-center justify-center rounded-full bg-surface-container-low">
          <Image source={POSES[hero.pose]} contentFit="contain" style={{ width: 50, height: 50 }} accessibilityLabel={t(POSE_LABELS[hero.pose])} />
        </View>
        <View className="min-w-0 flex-1 gap-1.5">
          <Pill
            icon="bolt"
            iconColor={colors['on-secondary-container']}
            label={hero.badge}
            uppercase
            weight="900"
            className="gap-0.5 rounded-full bg-secondary-container px-2.5 py-1"
            textClassName="text-on-secondary-container"
          />
          <Text variant="body-lg" weight="800" style={{ fontSize: 16, lineHeight: 22 }}>
            {t('home.quoted', { text: hero.message })}
          </Text>
        </View>
      </View>

      <View className="h-[1.5px] bg-surface-variant" />

      <View className="flex-row items-center justify-between gap-2">
        <Text variant="label-sm" weight="900" className="uppercase text-on-surface-variant" style={{ letterSpacing: 0.8 }}>
          {t('home.upNext')}
        </Text>
        <View className="min-w-0 shrink">
          <Pill
            icon={step.icon}
            iconColor={colors['on-primary-fixed-variant']}
            label={step.tag}
            uppercase
            weight="900"
            className="gap-1 rounded-full bg-primary-fixed px-2.5 py-1"
            textClassName="text-on-primary-fixed-variant"
          />
        </View>
      </View>

      <View className="gap-0.5">
        <Text variant="headline-md" weight="800">
          {step.title}
        </Text>
        <Text variant="body-sm" className="text-on-surface-variant">
          {step.subtitle}
        </Text>
      </View>

      {step.progress !== null || step.minutes !== null || step.reward ? (
        <View className="gap-1.5">
          {step.progress !== null ? <ProgressBar value={step.progress} height={10} /> : null}
          <View className="flex-row flex-wrap items-center gap-x-3.5 gap-y-1">
            {step.minutes !== null ? (
              <View className="flex-row items-center gap-1">
                <Icon name="timer" size={16} color={colors['on-surface-variant']} />
                <Text variant="label-md" weight="700" className="text-on-surface-variant">{`~${step.minutes} min`}</Text>
              </View>
            ) : null}
            {step.reward ? (
              <View className="flex-row items-center gap-1">
                <Icon name="bolt" size={16} color={colors.secondary} />
                <Text variant="label-md" weight="700" className="text-secondary">
                  {step.reward}
                </Text>
              </View>
            ) : null}
            {step.progressLabel && step.progress !== null ? (
              <Text variant="label-md" weight="700" className="ml-auto text-on-surface-variant">
                {step.progressLabel}
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}

      {step.tip ? (
        <View className="flex-row items-start gap-2.5 rounded-2xl bg-surface-container-low px-3 py-2.5">
          <Icon name="emoji_objects" size={20} color={colors.tertiary} />
          <Text variant="body-sm" weight="700" numberOfLines={3} className="min-w-0 flex-1">
            {t('home.tip', { tip: step.tip })}
          </Text>
        </View>
      ) : null}

      <TactileButton label={step.cta} trailingIcon="arrow_forward" onPress={onPress} />
    </Card>
  );
}
