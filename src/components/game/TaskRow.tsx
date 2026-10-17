import { Pressable, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { colors, game, liftOnDark } from '@/theme';

export type TaskStatus =
  | { kind: 'done'; statusLabel: string }
  | { kind: 'progress'; current: number; total: number };

export interface TaskRowProps {
  /** Material Symbols name for the quest's icon tile. */
  icon: string;
  title: string;
  status: TaskStatus;
  /** A second line under the title: what the quest is, how far along it is, or what finishing it did. */
  detail?: string;
  /** Draws the quest in flame colours (the streak quest) instead of green once done and blue while open. */
  flame?: boolean;
  /** Makes an unfinished quest a button that starts it. A finished quest is never pressable. */
  onPress?: () => void;
}

/** Tint colours are translucent so the same row reads on the light and the dark card. */
const TONES = {
  mint: { bg: 'rgba(16,185,129,0.10)', border: 'rgba(16,185,129,0.38)', tile: 'rgba(16,185,129,0.18)', ink: '#059669' },
  blue: { bg: 'rgba(61,90,254,0.07)', border: 'rgba(61,90,254,0.30)', tile: '#3D5AFE', ink: '' },
  flame: { bg: 'rgba(255,143,31,0.10)', border: 'rgba(255,143,31,0.38)', tile: 'rgba(255,143,31,0.20)', ink: '#C25E00' },
} as const;

/** One daily quest: done (struck through, with its reward line) or open (with its count and, for counted quests, a bar). */
export function TaskRow({ icon, title, status, detail, flame, onPress }: TaskRowProps) {
  const done = status.kind === 'done';
  const tone = flame ? TONES.flame : done ? TONES.mint : TONES.blue;
  const ink = tone.ink ? liftOnDark(tone.ink, 0.45) : colors.primary;
  const current = status.kind === 'progress' ? status.current : 0;
  const total = status.kind === 'progress' ? status.total : 0;
  const open = !done && !!onPress;

  // An untouched quest should say what tapping it will do. Once it has progress, the count is more useful.
  const chip = done ? status.statusLabel : current === 0 ? 'Start' : total > 1 ? `${current} / ${total}` : 'Continue';
  const label = `${title}. ${done ? status.statusLabel : total > 1 ? `${current} of ${total} done` : 'Not done yet'}.${detail ? ` ${detail}` : ''}`;

  const body = (
    <View
      className="gap-2.5 p-3"
      style={{ borderRadius: 18, backgroundColor: tone.bg, borderWidth: 2, borderColor: tone.border, boxShadow: `0 2px 0 0 ${tone.border}` }}
    >
      <View className="flex-row items-center gap-3">
        <View className="h-11 w-11 items-center justify-center" style={{ borderRadius: 14, backgroundColor: done || flame ? tone.tile : TONES.blue.tile }}>
          <Icon name={done && !flame ? 'check_circle' : icon} size={24} color={done || flame ? ink : '#ffffff'} />
        </View>
        <View className="min-w-0 flex-1 gap-0.5">
          <Text variant="body-md" weight="800" className={done && !flame ? 'line-through opacity-70' : ''}>
            {title}
          </Text>
          {detail ? (
            <Text variant="label-md" weight="700" numberOfLines={2} style={{ color: ink }}>
              {detail}
            </Text>
          ) : null}
        </View>
        <View className="flex-row items-center gap-0.5">
          <View className="rounded-full px-2.5 py-1.5" style={{ backgroundColor: done || flame ? tone.tile : 'rgba(61,90,254,0.14)' }}>
            <Text variant="label-sm" weight="900" className="uppercase" style={{ color: ink }}>
              {chip}
            </Text>
          </View>
          {open ? <Icon name="chevron_right" size={20} color={ink} /> : null}
        </View>
      </View>
      {/* A one-step quest has nothing to fill: its chip says it all. */}
      {!done && total > 1 ? <ProgressBar value={(current / total) * 100} height={8} color={game.blue} trackColor="rgba(61,90,254,0.14)" /> : null}
    </View>
  );

  if (!open) {
    return (
      <View accessible accessibilityLabel={label}>
        {body}
      </View>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint="Starts this quest" onPressIn={() => haptic.tap()} onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
      {body}
    </Pressable>
  );
}
