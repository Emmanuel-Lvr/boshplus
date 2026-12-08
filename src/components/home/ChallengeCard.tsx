import { Image } from 'expo-image';
import { View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { images } from '@/assets';
import { Icon } from '@/components/ui/Icon';
import { Pill } from '@/components/ui/Pill';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useCountdown } from '@/hooks/use-countdown';
import { useT } from '@/i18n';
import { secondsUntilMidnight } from '@/data/home';
import { colors } from '@/theme';

/** The ticking clock is its own component, so each second re-renders this one line and not the whole Home screen. */
function ChallengeTimer() {
  const t = useT();
  const countdown = useCountdown(secondsUntilMidnight());
  return (
    <View accessible accessibilityLabel={t('home.boss.timer', { time: countdown })} className="flex-row items-center gap-0.5">
      <Icon name="timer" size={15} color={colors.tertiary} />
      <Text variant="label-md" weight="800" className="text-tertiary">
        {countdown}
      </Text>
    </View>
  );
}

export interface ChallengeCardProps {
  title: string;
  /** The most the quiz can pay: each correct answer earns XP. */
  xp: number;
  onAccept: () => void;
}

/**
 * Today's mixed-practice quiz, dressed as a boss to beat: one row saying what it is and what it pays, and one button. The
 * button is tinted, not filled: Up next above it holds Home's one filled call to action, and the boss is the daily extra.
 */
export function ChallengeCard({ title, xp, onAccept }: ChallengeCardProps) {
  const t = useT();
  return (
    <Card lip={colors['tertiary-fixed-dim']} radius={24} className="gap-3 px-space-md py-3.5">
      <View className="flex-row items-center gap-3">
        <View className="h-14 w-14 items-center justify-center rounded-2xl bg-tertiary-fixed">
          <Image source={images.boss} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityLabel={t('home.boss.art')} />
        </View>
        <View className="min-w-0 flex-1 gap-1">
          <View className="flex-row flex-wrap items-center justify-between gap-1.5">
            <Pill
              icon="psychology"
              iconColor={colors['on-tertiary-fixed']}
              label={t('home.boss.pill')}
              weight="900"
              uppercase
              className="gap-1 rounded-full bg-tertiary-fixed px-2.5 py-1"
              textClassName="text-on-tertiary-fixed"
            />
            <ChallengeTimer />
          </View>
          <Text variant="body-lg" weight="800" numberOfLines={2} style={{ fontSize: 16, lineHeight: 21 }}>
            {title}
          </Text>
          <Text variant="label-md" weight="700" className="text-on-surface-variant" style={{ fontSize: 12 }}>
            {t('home.boss.reward', { xp })}
          </Text>
        </View>
      </View>
      <TactileButton
        label={t('home.boss.cta')}
        leadingIcon="swords"
        tone="soft"
        bgColor={colors['tertiary-fixed']}
        fgColor={colors['on-tertiary-fixed']}
        edgeColor={colors['tertiary-fixed-dim']}
        size="md"
        labelWeight="800"
        onPress={onAccept}
      />
    </Card>
  );
}
