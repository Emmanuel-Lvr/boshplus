import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { colors, glass, shadowSm } from '@/theme';

export type CommunityTab = 'league' | 'forum';

/** The Weekly League / Student Forum switcher. One component, so it looks the same on both tabs. */
export function CommunitySwitch({ active, onChange }: { active: CommunityTab; onChange: (v: CommunityTab) => void }) {
  const t = useT();
  return (
    <View accessibilityRole="tablist" className="flex-row gap-1 rounded-full bg-surface-container p-1">
      {(
        [
          ['league', 'leaderboard', t('community.league')],
          ['forum', 'forum', t('community.forum')],
        ] as const
      ).map(([id, icon, label]) => {
        const on = active === id;
        return (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (on) return;
              haptic.select();
              onChange(id);
            }}
            className="h-10 flex-1 flex-row items-center justify-center gap-1.5 rounded-full"
            style={{ backgroundColor: on ? colors['surface-container-lowest'] : 'transparent', boxShadow: on ? shadowSm : undefined }}
          >
            <Icon name={icon} size={18} color={on ? colors.primary : colors['on-surface-variant']} />
            <Text variant="label-md" numberOfLines={1} style={{ color: on ? colors.primary : colors['on-surface-variant'] }}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * The strip pinned under the Community header on both tabs: the switcher first, in the same place, then anything the
 * tab adds below it (the forum's search and topics). Switching tabs therefore never moves the switcher.
 */
export function CommunityBar({ active, onChange, children }: { active: CommunityTab; onChange: (v: CommunityTab) => void; children?: ReactNode }) {
  return (
    <View className="gap-space-sm px-gutter pb-space-sm pt-space-xs" style={{ backgroundColor: glass(0.95), boxShadow: shadowSm }}>
      <CommunitySwitch active={active} onChange={onChange} />
      {children}
    </View>
  );
}
