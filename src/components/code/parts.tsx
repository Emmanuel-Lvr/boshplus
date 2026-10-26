import { Image } from 'expo-image';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text as RNText, TextInput, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { languageLogos } from '@/assets';
import { haptic } from '@/lib/haptics';
import type { SymbolKey } from '@/studytools/code/edit';
import type { LanguageId, LanguageInfo } from '@/studytools/code/languages';
import { colors, FONT_SCALE_CAP, game } from '@/theme';

import { MONO } from './CodeEditor';

/** The colour pair for a language tile. */
export function languageColors(accent: LanguageInfo['accent']): { bg: string; fg: string } {
  switch (accent) {
    case 'primary':
      return { bg: colors['primary-fixed'], fg: colors.primary };
    case 'amber':
      return { bg: 'rgba(255,143,31,0.16)', fg: game['orange-edge'] };
    case 'rose':
      return { bg: 'rgba(255,77,106,0.14)', fg: game['rose-edge'] };
    case 'mint':
      return { bg: 'rgba(34,197,94,0.16)', fg: game['mint-edge'] };
    case 'tertiary':
      return { bg: colors['tertiary-fixed'], fg: colors.tertiary };
  }
}

/**
 * A language's logo on a white tile. The tile is white in both themes: the logos are drawn for a light background (the JS
 * letters and the SQL cylinder disappear on a dark one).
 */
export function LanguageLogo({ language, size = 44 }: { language: LanguageId; size?: number }) {
  const wide = language === 'sql';
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.28), backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(15,18,32,0.08)' }}
    >
      <Image source={languageLogos[language]} contentFit="contain" style={{ width: Math.round(size * (wide ? 0.82 : 0.66)), height: Math.round(size * (wide ? 0.82 : 0.66)) }} />
    </View>
  );
}

/** A small pill with an optional icon. */
export function Pill({ label, icon, bg, fg, weight = '800' }: { label: string; icon?: string; bg: string; fg: string; weight?: '700' | '800' | '900' }) {
  return (
    <View className="flex-row items-center gap-1 rounded-full px-2.5 py-1" style={{ backgroundColor: bg }}>
      {icon ? <Icon name={icon} size={13} color={fg} /> : null}
      <Text variant="label-sm" weight={weight} style={{ color: fg }}>
        {label}
      </Text>
    </View>
  );
}

/**
 * The row above the keyboard: undo and redo on the left, the symbols that are slow to find on a phone keyboard in the middle,
 * and a key on the right that puts the keyboard away. Taps never close the keyboard (except that last one).
 */
export function SymbolBar({
  keys,
  onKey,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onDone,
}: {
  keys: SymbolKey[];
  onKey: (key: SymbolKey) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onDone: () => void;
}) {
  const round = (icon: string, label: string, onPress: () => void, enabled: boolean, tint: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={{ width: 40, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', opacity: enabled ? 1 : 0.35 }}
    >
      <Icon name={icon} size={22} color={tint} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors['surface-container-low'], borderTopWidth: 1, borderTopColor: colors['outline-variant'], paddingVertical: 6 }}>
      <View style={{ flexDirection: 'row', paddingLeft: 4 }}>
        {round('undo', 'Undo', onUndo, canUndo, colors['on-surface'])}
        {round('redo', 'Redo', onRedo, canRedo, colors['on-surface'])}
      </View>
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 4, gap: 6, alignItems: 'center' }}>
        {keys.map((k) => (
          <Pressable
            key={k.label + k.insert}
            accessibilityRole="button"
            accessibilityLabel={`Insert ${k.name}`}
            onPress={() => {
              haptic.select();
              onKey(k);
            }}
            style={{ minWidth: 40, height: 36, paddingHorizontal: 10, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors['surface-container-lowest'], boxShadow: `0 2px 0 0 ${colors['outline-variant']}` }}
          >
            <RNText style={{ fontFamily: MONO, fontSize: 14, fontWeight: '700', color: colors['on-surface'] }}>{k.label}</RNText>
          </Pressable>
        ))}
      </ScrollView>
      <View style={{ paddingRight: 4 }}>{round('keyboard_hide', 'Hide the keyboard', onDone, true, colors.primary)}</View>
    </View>
  );
}

export interface MenuItem {
  id: string;
  label: string;
  icon: string;
  destructive?: boolean;
  disabled?: boolean;
}

/** A bottom sheet of actions (the editor's ⋮ menu). */
export function ActionMenu({ visible, title, items, onSelect, onClose }: { visible: boolean; title?: string; items: MenuItem[]; onSelect: (id: string) => void; onClose: () => void }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable accessibilityLabel="Close menu" onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(10,12,24,0.45)', justifyContent: 'flex-end' }}>
        <Pressable onPress={() => {}} style={{ backgroundColor: colors['surface-container-lowest'], borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 8, paddingBottom: 28, paddingHorizontal: 12 }}>
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors['outline-variant'], marginBottom: 8 }} />
          {title ? (
            <Text variant="label-md" weight="800" className="px-3 pb-1 uppercase tracking-wider text-on-surface-variant">
              {title}
            </Text>
          ) : null}
          {items.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              disabled={item.disabled}
              onPress={() => {
                onClose();
                onSelect(item.id);
              }}
              style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 12, borderRadius: 14, opacity: item.disabled ? 0.4 : 1 }}
            >
              <Icon name={item.icon} size={22} color={item.destructive ? colors.error : colors['on-surface-variant']} />
              <Text variant="body-lg" weight="700" style={{ color: item.destructive ? colors.error : colors['on-surface'] }}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** A small dialog with one text field (renaming a project or a file). */
export function TextPrompt({
  visible,
  title,
  initial,
  placeholder,
  confirmLabel = 'Save',
  error,
  onSubmit,
  onClose,
}: {
  visible: boolean;
  title: string;
  initial: string;
  placeholder?: string;
  confirmLabel?: string;
  /** Shown under the field (e.g. "That name is taken"). */
  error?: string | null;
  onSubmit: (value: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <PromptBody title={title} initial={initial} placeholder={placeholder} confirmLabel={confirmLabel} error={error} onSubmit={onSubmit} onClose={onClose} />
    </Modal>
  );
}

/** The dialog's content. It mounts each time the dialog opens, so the field always starts from `initial`. */
function PromptBody({
  title,
  initial,
  placeholder,
  confirmLabel,
  error,
  onSubmit,
  onClose,
}: {
  title: string;
  initial: string;
  placeholder?: string;
  confirmLabel: string;
  error?: string | null;
  onSubmit: (value: string) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(10,12,24,0.45)', justifyContent: 'center', padding: 24 }}>
        <Pressable onPress={() => {}} style={{ backgroundColor: colors['surface-container-lowest'], borderRadius: 20, padding: 20, gap: 12 }}>
          <Text variant="headline-sm">{title}</Text>
          <TextInput maxFontSizeMultiplier={FONT_SCALE_CAP.input}
            value={value}
            onChangeText={setValue}
            placeholder={placeholder}
            placeholderTextColor={colors.outline}
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            selectTextOnFocus
            returnKeyType="done"
            onSubmitEditing={() => onSubmit(value)}
            accessibilityLabel={title}
            style={{ height: 48, borderRadius: 12, paddingHorizontal: 14, backgroundColor: colors['surface-container'], color: colors['on-surface'], fontSize: 16 }}
          />
          {error ? (
            <Text variant="body-sm" style={{ color: colors.error }}>
              {error}
            </Text>
          ) : null}
          <View className="flex-row justify-end gap-2">
            <Pressable accessibilityRole="button" onPress={onClose} style={{ minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' }}>
              <Text variant="label-lg" weight="800" className="text-on-surface-variant">
                Cancel
              </Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => onSubmit(value)} style={{ minHeight: 44, paddingHorizontal: 18, borderRadius: 12, justifyContent: 'center', backgroundColor: colors.primary }}>
              <Text variant="label-lg" weight="800" style={{ color: colors['on-primary'] }}>
                {confirmLabel}
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </KeyboardAvoidingView>
  );
}
