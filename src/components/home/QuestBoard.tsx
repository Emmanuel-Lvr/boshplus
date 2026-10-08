import { View } from 'react-native';

import { TaskRow } from '@/components/game/TaskRow';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Glow } from '@/components/ui/motion';
import { Pill } from '@/components/ui/Pill';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useCountdown } from '@/hooks/use-countdown';
import { resetLabel, secondsUntilMidnight, type MissionTask } from '@/data/home';
import { colors } from '@/theme';

/** The ticking clock is its own component, so each second re-renders this one line and not the whole Home screen. */
function ResetsIn() {
  const [h, m] = useCountdown(secondsUntilMidnight()).split(':').map(Number);
  return (
    <Text variant="label-md" weight="700" className="text-on-surface-variant">
      {`Today · resets in ${resetLabel(h * 3600 + m * 60)}`}
    </Text>
  );
}

export interface QuestBoardProps {
  tasks: MissionTask[];
  /** XP earned so far today. */
  xpToday: number;
  /** Every quest is done. */
  complete: boolean;
  ctaLabel: string;
  onCta: () => void;
  /** Starts a quest when its row is tapped. */
  onTask: (id: MissionTask['id']) => void;
}

/** Today's quests: tap one to start it, or use the button to go to whichever is still open. */
export function QuestBoard({ tasks, xpToday, complete, ctaLabel, onCta, onTask }: QuestBoardProps) {
  return (
    <Card radius={24} lip="#d5d8e8" soft="0 12px 24px rgba(24,60,230,0.06)" className="gap-space-md overflow-hidden p-space-md">
      <Glow color="rgba(24,60,230,0.05)" size={160} style={{ position: 'absolute', right: -48, top: -48 }} />
      {/* The XP pill drops under the title when the row is too narrow for both (a small phone, or a big XP number) instead of cutting the title off.
          Yoga only breaks the line when the title block cannot shrink, so it is sized by its content (grow, no shrink) and capped at the row width. */}
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <View className="flex-row items-center gap-3" style={{ flexGrow: 1, maxWidth: '100%' }}>
          <View className="h-11 w-11 items-center justify-center rounded-xl bg-primary-container">
            <Icon name={complete ? 'check_circle' : 'stars'} size={26} color="#ffffff" />
          </View>
          <View className="min-w-0 shrink">
            <Text variant="headline-sm" weight="800" numberOfLines={1}>
              {complete ? 'Quests Complete! 🎉' : 'Daily Quest Board 🎯'}
            </Text>
            <ResetsIn />
          </View>
        </View>
        <Pill
          icon="bolt"
          iconSize={16}
          iconColor={colors['on-secondary-container']}
          label={`+${xpToday} XP`}
          variant="label-md"
          weight="900"
          className="gap-1 rounded-full bg-secondary-container px-2.5 py-1.5"
          textClassName="text-on-secondary-container"
        />
      </View>
      <View className="gap-2.5">
        {tasks.map((t) => (
          <TaskRow key={t.id} icon={t.icon} title={t.title} detail={t.detail} status={t.status} flame={t.flame} onPress={() => onTask(t.id)} />
        ))}
      </View>
      <TactileButton label={ctaLabel} trailingIcon="arrow_forward" onPress={onCta} />
    </Card>
  );
}
