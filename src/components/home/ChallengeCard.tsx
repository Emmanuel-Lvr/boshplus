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
import { colors, game } from '@/theme';

/** The ticking clock is its own component, so each second re-renders this one chip and not the whole Home screen. */
function ChallengeTimer({ bare }: { bare?: boolean }) {
  const countdown = useCountdown(secondsUntilMidnight());
  if (bare) {
    return (
      <View accessible accessibilityLabel={`New boss quiz in ${countdown}`} className="flex-row items-center gap-0.5">
        <Icon name="timer" size={15} color={colors.tertiary} />
        <Text variant="label-md" weight="800" className="text-tertiary">
          {countdown}
        </Text>
      </View>
    );
  }
  return (
    <View accessible accessibilityLabel={`New boss quiz in ${countdown}`} className="flex-row items-center gap-1 rounded-full bg-tertiary-fixed px-2.5 py-1.5">
      <Icon name="timer" size={16} color={colors.tertiary} />
      <Text variant="stats-counter" weight="800" className="text-tertiary" style={{ fontSize: 14, lineHeight: 18 }}>
        {countdown}
      </Text>
    </View>
  );
}

export interface ChallengeCardProps {
  title: string;
  description: string;
  /** The most the quiz can pay: each correct answer earns XP. */
  xp: number;
  onAccept: () => void;
  /** One row and a smaller button, for Home, where the Up next card leads. */
  compact?: boolean;
}

/** Today's mixed-practice quiz, dressed as a boss to beat: what it is, what it can earn, and a single button. */
export function ChallengeCard({ title, description, xp, onAccept, compact }: ChallengeCardProps) {
  if (compact) {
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
              <ChallengeTimer bare />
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
  return (
    <Card lip={colors['tertiary-fixed-dim']} radius={24} className="gap-3 p-space-md">
      <View className="flex-row items-center justify-between gap-2">
        <Pill
          icon="psychology"
          iconColor={colors['on-tertiary-fixed']}
          label="Daily Boss Quiz"
          weight="900"
          uppercase
          className="gap-1.5 rounded-full bg-tertiary-fixed px-2.5 py-1.5"
          textClassName="text-on-tertiary-fixed"
        />
        <ChallengeTimer />
      </View>
      <View className="gap-1">
        <Text variant="headline-md" weight="800">
          {title}
        </Text>
        <View className="flex-row items-center gap-2">
          <Text variant="body-sm" className="min-w-0 flex-1 text-on-surface-variant">
            {description}
          </Text>
          <Image source={images.boss} contentFit="contain" style={{ width: 76, height: 70 }} accessibilityLabel="Professor Ollie ready for the boss" />
        </View>
      </View>
      <View className="flex-row flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl bg-surface-container-low px-3 py-2.5">
        <View className="flex-row items-center gap-1">
          <Icon name="bolt" size={18} color={colors.secondary} />
          <Text variant="label-md" weight="800">{`Up to +${xp} XP`}</Text>
        </View>
        <View className="flex-row items-center gap-1">
          <Icon name="local_fire_department" size={18} color={game.orange} />
          <Text variant="label-md" weight="800">
            Keeps your streak alive
          </Text>
        </View>
      </View>
      <TactileButton label="Take on the Boss" leadingIcon="swords" tone="tertiary" onPress={onAccept} />
    </Card>
  );
}
