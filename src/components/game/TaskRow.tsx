import { View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Text } from '@/components/ui/Text';
import { colors } from '@/theme';

export type TaskStatus =
  | { kind: 'done'; statusLabel: string }
  | { kind: 'progress'; current: number; total: number };

export interface TaskRowProps {
  title: string;
  status: TaskStatus;
}

const EMERALD = '#059669';

/** One daily-mission line: completed (struck through) or in progress with a bar. */
export function TaskRow({ title, status }: TaskRowProps) {
  if (status.kind === 'done') {
    return (
      <View className="flex-row items-center justify-between rounded-xl bg-surface-container-low p-3">
        <View className="flex-row items-center gap-3">
          <View className="h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15">
            <Icon name="check" size={18} color={EMERALD} />
          </View>
          <Text variant="body-md" className="line-through opacity-75">
            {title}
          </Text>
        </View>
        <Text variant="label-sm" weight="700" className="uppercase text-emerald-600">
          {status.statusLabel}
        </Text>
      </View>
    );
  }

  return (
    <View className="gap-2 rounded-xl bg-surface-container-low p-3">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-3">
          <View className="h-7 w-7 items-center justify-center rounded-lg bg-primary/10">
            <Icon name="timelapse" size={18} color={colors.primary} />
          </View>
          <Text variant="body-md" weight="600">
            {title}
          </Text>
        </View>
        <Text variant="label-md" weight="800" className="text-primary">
          {status.current}/{status.total}
        </Text>
      </View>
      <View className="pl-0.5">
        <ProgressBar value={(status.current / status.total) * 100} height={8} />
      </View>
    </View>
  );
}
