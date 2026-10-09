import type { ReactNode } from 'react';
import { Pressable, Switch, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Reveal } from '@/components/ui/motion';
import { Surface } from '@/components/ui/Surface';
import { Text } from '@/components/ui/Text';
import { colors } from '@/theme';

/** One titled card of the Settings screen. `index` is its place on the screen: the cards ease in one after another. */
export function SettingsSection({ icon, title, index = 0, children }: { icon: string; title: string; index?: number; children: ReactNode }) {
  return (
    <Reveal index={index}>
      <Surface className="gap-space-md rounded-xl bg-surface-container-lowest p-space-md">
        <View className="flex-row items-center gap-space-xs">
          <Icon name={icon} size={22} color={colors.primary} />
          <Text variant="headline-sm" accessibilityRole="header">
            {title}
          </Text>
        </View>
        {children}
      </Surface>
    </Reveal>
  );
}

/** A setting that is on or off: its name, a line saying what it does, and the switch. */
export function SwitchRow({ title, help, value, onChange }: { title: string; help: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <View className="flex-row items-center gap-space-sm">
      <View className="min-w-0 flex-1">
        <Text variant="label-lg" weight="700">
          {title}
        </Text>
        <Text variant="body-sm" className="text-on-surface-variant">
          {help}
        </Text>
      </View>
      <Switch accessibilityLabel={title} value={value} onValueChange={onChange} trackColor={{ true: colors.primary, false: colors['surface-container-highest'] }} />
    </View>
  );
}

/** A row that opens something: a title, an optional line under it and a chevron. */
export function LinkRow({ title, detail, onPress }: { title: string; detail?: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={title} onPress={onPress} className="min-h-[44px] flex-row items-center gap-space-sm">
      <View className="min-w-0 flex-1">
        <Text variant="label-lg" weight="700">
          {title}
        </Text>
        {detail ? (
          <Text variant="body-sm" numberOfLines={1} className="text-on-surface-variant">
            {detail}
          </Text>
        ) : null}
      </View>
      <Icon name="chevron_right" size={22} color={colors['on-surface-variant']} />
    </Pressable>
  );
}
