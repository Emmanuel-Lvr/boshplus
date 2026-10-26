import { Image } from 'expo-image';
import { View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { images } from '@/assets';
import { Icon } from '@/components/ui/Icon';
import { Pill } from '@/components/ui/Pill';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useCountdown } from '@/hooks/use-countdown';
import { secondsUntilMidnight } from '@/data/home';
import { colors } from '@/theme';

/** The ticking clock is its own component, so each second re-renders this one line and not the whole Home screen. */
function ChallengeTimer() {
  const countdown = useCountdown(secondsUntilMidnight());
  return (
    <View accessible accessibilityLabel={`New boss quiz in ${countdown}`} className="flex-row items-center gap-0.5">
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

/** Today's mixed-practice quiz, dressed as a boss to beat: one row saying what it is and what it pays, and one button. */
export function ChallengeCard({ title, xp, onAccept }: ChallengeCardProps) {
  return (
    <Card lip={colors['tertiary-fixed-dim']} radius={24} className="gap-3 px-space-md py-3.5">
      <View className="flex-row items-center gap-3">
        <Image source={images.boss} contentFit="contain" style={{ width: 64, height: 58 }} accessibilityLabel="Professor Ollie ready for the boss" />
        <View className="min-w-0 flex-1 gap-1">
          <View className="flex-row flex-wrap items-center justify-between gap-1.5">
            <Pill
              icon="psychology"
              iconColor={colors['on-tertiary-fixed']}
              label="Daily Boss Quiz"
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
            {`Up to +${xp} XP · keeps your streak alive`}
          </Text>
        </View>
      </View>
      <TactileButton label="Take on the Boss" leadingIcon="swords" tone="tertiary" size="md" height={44} labelWeight="800" onPress={onAccept} />
    </Card>
  );
}
