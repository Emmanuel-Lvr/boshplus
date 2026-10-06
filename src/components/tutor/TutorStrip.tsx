import { Pressable, ScrollView, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import type { TutorMode } from '@/store/settings';
import { colors, shadowSm } from '@/theme';

export interface FocusOption {
  id: string;
  label: string;
}

/**
 * The bar under the header: pick which subject you are working on, switch between guided help and direct answers,
 * and start a new chat. Pinned, so it stays in reach while the conversation scrolls.
 */
export function TutorStrip({
  subjects,
  focus,
  onFocus,
  mode,
  onMode,
  onNewChat,
  canClear,
}: {
  subjects: FocusOption[];
  focus: string | null;
  onFocus: (id: string | null) => void;
  mode: TutorMode;
  onMode: (mode: TutorMode) => void;
  onNewChat: () => void;
  canClear: boolean;
}) {
  const t = useT();
  const guided = mode === 'guided';

  return (
    <View className="gap-2 bg-surface-container-low pb-2 pt-1.5" style={{ boxShadow: shadowSm }}>
      <View className="flex-row items-center gap-2 pl-space-md pr-space-sm">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={guided ? t('tutor.mode.guidedHelp') : t('tutor.mode.directHelp')}
          onPress={() => {
            haptic.select();
            onMode(guided ? 'direct' : 'guided');
          }}
          className="h-9 flex-row items-center gap-1.5 rounded-full px-3"
          style={{ backgroundColor: guided ? colors['tertiary-fixed'] : colors['secondary-container'] }}
        >
          <Icon name={guided ? 'psychology' : 'bolt'} size={17} color={guided ? colors['on-tertiary-fixed'] : colors['on-secondary-container']} />
          <Text variant="label-md" weight="800" style={{ color: guided ? colors['on-tertiary-fixed'] : colors['on-secondary-container'] }}>
            {guided ? t('tutor.mode.guided') : t('tutor.mode.direct')}
          </Text>
        </Pressable>
        <Text variant="label-sm" className="flex-1 text-on-surface-variant" numberOfLines={1}>
          {guided ? t('tutor.mode.guidedShort') : t('tutor.mode.directShort')}
        </Text>
        {canClear ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('tutor.newChat')}
            onPress={onNewChat}
            hitSlop={6}
            className="h-9 flex-row items-center gap-1.5 rounded-full bg-surface-container-highest px-3"
          >
            <Icon name="add_comment" size={17} color={colors['on-surface-variant']} />
            <Text variant="label-md" weight="700" className="text-on-surface-variant">
              {t('tutor.newChat')}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {subjects.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
          {[{ id: '', label: t('tutor.all') }, ...subjects].map((s) => {
            const on = (focus ?? '') === s.id;
            return (
              <Pressable
                key={s.id || 'all'}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  haptic.select();
                  onFocus(s.id || null);
                }}
                className="h-8 justify-center rounded-full px-3.5"
                style={{ backgroundColor: on ? colors.primary : colors['surface-container-lowest'], boxShadow: on ? shadowSm : `0 2px 0 0 ${colors['outline-variant']}` }}
              >
                <Text variant="label-md" weight={on ? '800' : '700'} numberOfLines={1} style={{ color: on ? colors['on-primary'] : colors['on-surface'] }}>
                  {s.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );
}
