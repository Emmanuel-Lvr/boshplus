import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AutoSaveRow, UnitOffline } from '@/components/learn/UnitOffline';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import type { UnitRow } from '@/data/learn';
import { useSheetSound } from '@/hooks/use-sound';
import { colors, game } from '@/theme';

/** The unit's round badge: a tick when done, its number when open, a padlock when locked. */
function Badge({ row }: { row: UnitRow }) {
  if (row.state === 'done') {
    return (
      <View className="h-11 w-11 items-center justify-center rounded-full" style={{ backgroundColor: game.mint, boxShadow: `0 3px 0 0 ${game['mint-edge']}` }}>
        <Icon name="check" size={24} color="#ffffff" />
      </View>
    );
  }
  if (row.state === 'locked') {
    return (
      <View className="h-11 w-11 items-center justify-center rounded-full" style={{ backgroundColor: game.line }}>
        <Icon name="lock" size={22} color={colors.outline} />
      </View>
    );
  }
  return (
    <View className="h-11 w-11 items-center justify-center rounded-full bg-primary-container" style={{ boxShadow: `0 3px 0 0 ${game['blue-edge']}` }}>
      <Text variant="stats-counter" weight="900" style={{ fontSize: 18, lineHeight: 22, color: '#ffffff' }}>
        {row.number}
      </Text>
    </View>
  );
}

/** Opened from the unit name in the Learn header: every unit by its full name, with how far the student is through it. */
export function UnitPickerSheet({
  visible,
  subject,
  rows,
  selected,
  onPick,
  onClose,
}: {
  visible: boolean;
  subject: string;
  rows: UnitRow[];
  /** The unit on screen, or "all" for the whole course path. */
  selected: string;
  onPick: (unitId: string) => void;
  onClose: () => void;
}) {
  useSheetSound(visible);
  const insets = useSafeAreaInsets();
  const allOn = selected === 'all';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View className="flex-1 justify-end" style={{ backgroundColor: 'rgba(20,20,43,0.5)' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close the unit list" onPress={onClose} style={{ flex: 1 }} />
        <View
          className="rounded-t-[24px] bg-surface-container-lowest px-gutter pt-3"
          style={{ maxHeight: '85%', paddingBottom: Math.max(insets.bottom, 16) + 8, boxShadow: '0 -12px 32px rgba(20,20,43,0.12)' }}
        >
          <View className="mb-3 h-1 w-9 self-center rounded-full bg-outline-variant" />
          <View className="mb-4 flex-row items-center justify-between gap-space-sm">
            <View className="min-w-0 flex-1 gap-0.5">
              <Text variant="label-sm" numberOfLines={1} className="uppercase text-on-surface-variant">
                {`${subject} · ${rows.length} ${rows.length === 1 ? 'unit' : 'units'}`}
              </Text>
              <Text variant="headline-md" accessibilityRole="header">
                Choose a Unit
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={6} className="h-11 w-11 items-center justify-center rounded-full bg-surface-container">
              <Icon name="close" size={22} color={colors['on-surface-variant']} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {rows.map((row) => {
              const on = row.id === selected;
              const locked = row.state === 'locked';
              return (
                <Pressable
                  key={row.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`Unit ${row.number}, ${row.title}, ${row.state === 'current' ? 'you are here' : row.state}. ${row.done} of ${row.total} lessons`}
                  onPress={() => onPick(row.id)}
                  className="flex-row items-center gap-space-sm rounded-2xl p-3"
                  style={{
                    minHeight: 72,
                    borderWidth: 2,
                    borderColor: on ? colors['primary-container'] : 'transparent',
                    backgroundColor: on ? colors['primary-fixed'] : locked ? colors['surface-container-lowest'] : colors['surface-container-low'],
                    boxShadow: on || !locked ? undefined : `0 0 0 1px ${colors['surface-container']}`,
                  }}
                >
                  <Badge row={row} />
                  <View className="min-w-0 flex-1 gap-1">
                    <View className="flex-row items-center justify-between gap-2">
                      <Text variant="label-lg" weight="800" numberOfLines={1} className={`shrink ${locked ? 'text-on-surface-variant' : ''}`}>
                        {row.title}
                      </Text>
                      {row.state === 'current' ? (
                        <View className="rounded-full bg-primary px-2 py-0.5">
                          <Text variant="label-sm" className="uppercase text-on-primary">
                            You&apos;re here
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    {/* Lessons approved after the app was built: saved, saving, or a Save button. */}
                    <UnitOffline unitId={row.id} unitTitle={row.title} />
                    {row.state === 'current' || row.state === 'open' ? (
                      <View className="flex-row items-center gap-2">
                        <View className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-container-lowest">
                          <View className="h-full rounded-full bg-primary-container" style={{ width: `${row.total ? Math.round((row.done / row.total) * 100) : 0}%` }} />
                        </View>
                        <Text variant="label-md" weight="800" className="text-on-surface-variant">
                          {`${row.done} of ${row.total}`}
                        </Text>
                      </View>
                    ) : (
                      <Text variant="body-sm" numberOfLines={1} className="text-on-surface-variant">
                        {row.note}
                      </Text>
                    )}
                  </View>
                </Pressable>
              );
            })}

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: allOn }}
              onPress={() => onPick('all')}
              className="flex-row items-center justify-center gap-1.5 self-center rounded-full px-4 py-2"
              style={{ minHeight: 44, backgroundColor: allOn ? colors['primary-fixed'] : 'transparent' }}
            >
              <Icon name="route" size={20} color={colors.primary} />
              <Text variant="label-lg" weight="800" className="text-primary">
                See the whole course path
              </Text>
            </Pressable>
            <AutoSaveRow />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
