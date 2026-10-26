import { Children, isValidElement, type ReactNode } from 'react';
import { Pressable, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackHeader } from '@/components/layout/BackHeader';
import { Icon } from '@/components/ui/Icon';
import { Reveal } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { colors } from '@/theme';

/**
 * The pieces every Settings screen is built from, so they all look and feel alike:
 *   SettingsPage  the screen: a back header, a scrolling column
 *   Group         a rounded card of rows with a small label above and an optional note below
 *   NavRow        a row that opens another screen (icon tile, title, current value, chevron)
 *   ToggleRow     an on/off row with a line saying what it does
 *   ChoiceRow     one choice among several (a tick shows the chosen one)
 *   ActionRow     a row that does something right away (log out, clear data): red when it is dangerous
 *   InfoRow       a read-only row
 */

/** A screen of Settings: the back header and a scrolling, centred column. `index` of each Group eases the groups in one after another. */
export function SettingsPage({ title, children }: { title: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1 bg-surface">
      <BackHeader title={title} />
      <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, paddingBottom: Math.max(insets.bottom, 16) + 32 }} showsVerticalScrollIndicator={false}>
        <View className="w-full max-w-md gap-space-lg self-center">{children}</View>
      </ScrollView>
    </View>
  );
}

const hairline = { height: 1, backgroundColor: colors['outline-variant'], opacity: 0.4, marginLeft: 16 } as const;

/** A card of rows with hairlines between them, a small heading above (optional) and an explanatory note below (optional). */
export function Group({ label, note, index = 0, children }: { label?: string; note?: string; index?: number; children: ReactNode }) {
  const rows = Children.toArray(children).filter((c) => isValidElement(c));
  return (
    <Reveal index={index} className="gap-1.5">
      {label ? (
        <Text variant="label-sm" weight="800" accessibilityRole="header" className="px-1 uppercase tracking-wider text-on-surface-variant">
          {label}
        </Text>
      ) : null}
      <View className="overflow-hidden rounded-2xl bg-surface-container-lowest" style={{ boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
        {rows.map((row, i) => (
          <View key={i}>
            {i > 0 ? <View style={hairline} /> : null}
            {row}
          </View>
        ))}
      </View>
      {note ? (
        <Text variant="body-sm" className="px-1 text-on-surface-variant">
          {note}
        </Text>
      ) : null}
    </Reveal>
  );
}

/** The rounded coloured square that holds a row's icon. */
export function IconTile({ icon, tone = 'primary' }: { icon: string; tone?: 'primary' | 'secondary' | 'tertiary' | 'neutral' | 'danger' }) {
  const look = {
    primary: [colors['primary-fixed'], colors.primary],
    secondary: [colors['secondary-fixed'], colors.secondary],
    tertiary: [colors['tertiary-fixed'], colors.tertiary],
    neutral: [colors['surface-container-high'], colors['on-surface-variant']],
    danger: [colors['error-container'], colors.error],
  }[tone];
  return (
    <View className="h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: look[0] }}>
      <Icon name={icon} size={20} color={look[1]} />
    </View>
  );
}

const ROW = 'min-h-[56px] flex-row items-center gap-3 px-4 py-2.5';

/** A row that opens something. `value` is what is chosen now ("English"); `badge` draws attention (a dot, a short word). */
export function NavRow({ icon, tone, title, value, detail, badge, badgeTone = 'error', onPress }: { icon?: string; tone?: Parameters<typeof IconTile>[0]['tone']; title: string; value?: string; detail?: string; badge?: string; /** Red for something that needs attention (the default), blue for news. */ badgeTone?: 'error' | 'primary'; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={value ? `${title}, ${value}` : title} onPress={onPress} className={ROW} style={({ pressed }) => ({ backgroundColor: pressed ? colors['surface-container-low'] : 'transparent' })}>
      {icon ? <IconTile icon={icon} tone={tone} /> : null}
      <View className="min-w-0 flex-1">
        <Text variant="label-lg" weight="700">
          {title}
        </Text>
        {detail ? (
          <Text variant="body-sm" numberOfLines={2} className="text-on-surface-variant">
            {detail}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="body-sm" numberOfLines={1} className="max-w-[45%] text-on-surface-variant">
          {value}
        </Text>
      ) : null}
      {badge ? (
        <View className={`rounded-full px-2 py-0.5 ${badgeTone === 'primary' ? 'bg-primary' : 'bg-error'}`}>
          <Text variant="label-sm" weight="800" className={badgeTone === 'primary' ? 'text-on-primary' : 'text-on-error'}>
            {badge}
          </Text>
        </View>
      ) : null}
      <Icon name="chevron_right" size={22} color={colors.outline} />
    </Pressable>
  );
}

/** A setting that is on or off: its name, a line saying what it does, and the switch. The whole row can be pressed. */
export function ToggleRow({ icon, tone, title, help, value, onChange }: { icon?: string; tone?: Parameters<typeof IconTile>[0]['tone']; title: string; help?: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    // With a line of help the row can run long, so the icon and the switch line up with the title instead of floating mid-row.
    <Pressable accessibilityRole="switch" accessibilityLabel={title} accessibilityState={{ checked: value }} onPress={() => onChange(!value)} className={help ? 'min-h-[56px] flex-row items-start gap-3 px-4 py-3' : ROW}>
      {icon ? <IconTile icon={icon} tone={tone} /> : null}
      <View className="min-w-0 flex-1">
        <Text variant="label-lg" weight="700">
          {title}
        </Text>
        {help ? (
          <Text variant="body-sm" className="text-on-surface-variant">
            {help}
          </Text>
        ) : null}
      </View>
      <Switch accessibilityLabel={title} value={value} onValueChange={onChange} trackColor={{ true: colors.primary, false: colors['surface-container-highest'] }} style={help ? { marginTop: 1 } : undefined} />
    </Pressable>
  );
}

/** Kept for the reminder rows, which were written against the old name. */
export const SwitchRow = ToggleRow;

/** One choice among several: the chosen one shows a tick. */
export function ChoiceRow({ title, detail, selected, onPress }: { title: string; detail?: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={title} accessibilityState={{ selected }} onPress={onPress} className={ROW}>
      <View className="min-w-0 flex-1">
        <Text variant="label-lg" weight={selected ? '800' : '700'}>
          {title}
        </Text>
        {detail ? (
          <Text variant="body-sm" className="text-on-surface-variant">
            {detail}
          </Text>
        ) : null}
      </View>
      {selected ? <Icon name="check" size={22} color={colors.primary} /> : null}
    </Pressable>
  );
}

/** A row that does something at once. `danger` makes it red (log out of everything, delete). */
export function ActionRow({ icon, title, detail, danger = false, disabled = false, onPress }: { icon: string; title: string; detail?: string; danger?: boolean; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} className={ROW} style={{ opacity: disabled ? 0.5 : 1 }}>
      <IconTile icon={icon} tone={danger ? 'danger' : 'neutral'} />
      <View className="min-w-0 flex-1">
        <Text variant="label-lg" weight="700" style={{ color: danger ? colors.error : colors['on-surface'] }}>
          {title}
        </Text>
        {detail ? (
          <Text variant="body-sm" className="text-on-surface-variant">
            {detail}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/** A read-only row: a label and its value. */
export function InfoRow({ title, value }: { title: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${title}, ${value}`} className={ROW}>
      <Text variant="label-lg" weight="700" className="flex-1">
        {title}
      </Text>
      <Text variant="body-sm" selectable className="text-on-surface-variant">
        {value}
      </Text>
    </View>
  );
}

/** Free content inside a Group (a block of text, the voice preview) with the same padding as a row. */
export function Block({ children }: { children: ReactNode }) {
  return <View className="gap-1.5 px-4 py-3">{children}</View>;
}
