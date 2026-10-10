import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text as RNText, TextInput, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import type { SymbolKey } from '@/studytools/code/edit';
import { tokenize } from '@/studytools/code/highlight';
import type { Grammar, LanguageInfo } from '@/studytools/code/languages';
import { colors, game } from '@/theme';

import { EDITOR_BG, MONO } from './CodeEditor';

/** The colour pair for a language tile, from the app's accent names. */
export function languageColors(accent: LanguageInfo['accent']): { bg: string; fg: string } {
  switch (accent) {
    case 'primary':
      return { bg: colors['primary-fixed'], fg: colors.primary };
    case 'secondary':
      return { bg: colors['secondary-fixed'], fg: colors.secondary };
    case 'tertiary':
      return { bg: colors['tertiary-fixed'], fg: colors.tertiary };
    case 'mint':
      return { bg: 'rgba(34,197,94,0.16)', fg: game['mint-edge'] };
    case 'rose':
      return { bg: 'rgba(255,77,106,0.14)', fg: game['rose-edge'] };
    case 'amber':
      return { bg: 'rgba(255,143,31,0.16)', fg: game['orange-edge'] };
  }
}

/** A square tile with a language's short mark ("Py", "JS"), the stand-in for the Stitch logos. */
export function LanguageTile({ language, size = 44 }: { language: LanguageInfo; size?: number }) {
  const { bg, fg } = languageColors(language.accent);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no" style={{ width: size, height: size, borderRadius: 12, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text variant="label-md" weight="900" style={{ color: fg, fontSize: language.mark.length > 2 ? 13 : 16 }}>
        {language.mark}
      </Text>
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

/** A few lines of code on the editor's dark surface, coloured, not editable (template cards, recents). */
export function MiniCode({ code, grammar, fileName, lines = 5, right }: { code: string; grammar: Grammar; fileName?: string; lines?: number; right?: string }) {
  const clipped = code.split('\n').slice(0, lines).join('\n').replace(/\s+$/, '');
  const tokens = tokenize(clipped, grammar);
  const colorFor: Record<string, string> = {
    plain: '#e2e8f0',
    keyword: '#a78bfa',
    flow: '#22d3ee',
    builtin: '#7b93ff',
    string: '#4ade80',
    number: '#ff9f43',
    comment: '#64748b',
    operator: '#22d3ee',
    tag: '#ff8f6b',
    attr: '#ffc857',
    variable: '#ffc857',
  };
  return (
    <View style={{ backgroundColor: EDITOR_BG, borderRadius: 12, padding: 12 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {fileName ? (
        <View className="mb-2 flex-row items-center justify-between">
          <View className="flex-row items-center gap-1">
            {['#ff5f57', '#febc2e', '#28c840'].map((c) => (
              <View key={c} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c }} />
            ))}
            <RNText style={{ marginLeft: 6, color: '#94a3b8', fontFamily: MONO, fontSize: 11 }}>{fileName}</RNText>
          </View>
          {right ? <RNText style={{ color: '#64748b', fontFamily: MONO, fontSize: 10 }}>{right}</RNText> : null}
        </View>
      ) : null}
      <RNText numberOfLines={lines} style={{ fontFamily: MONO, fontSize: 12, lineHeight: 19, color: '#e2e8f0' }}>
        {tokens.map((t, i) => (
          <RNText key={i} style={{ color: colorFor[t.kind], fontStyle: t.kind === 'comment' ? 'italic' : 'normal' }}>
            {t.text}
          </RNText>
        ))}
      </RNText>
    </View>
  );
}

/** The row of symbol keys above the keyboard. Taps never close the keyboard. */
export function SymbolBar({ keys, onKey }: { keys: SymbolKey[]; onKey: (key: SymbolKey) => void }) {
  return (
    <View style={{ backgroundColor: colors['surface-container-low'], borderTopWidth: 1, borderTopColor: colors['outline-variant'] }}>
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 8, paddingVertical: 6, gap: 6 }}>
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
    </View>
  );
}

/** A small square icon button for the editor's toolbar. */
export function ToolbarButton({ icon, label, onPress, disabled, active }: { icon: string; label: string; onPress: () => void; disabled?: boolean; active?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, selected: !!active }}
      disabled={disabled}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={{ width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? colors['primary-fixed'] : colors['surface-container'], opacity: disabled ? 0.4 : 1 }}
    >
      <Icon name={icon} size={19} color={active ? colors.primary : colors['on-surface']} />
    </Pressable>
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
          <TextInput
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

/** A section title with an optional note on the right (hub sections). */
export function SectionTitle({ icon, title, note, right }: { icon: string; title: string; note?: string; right?: ReactNode }) {
  return (
    <View className="flex-row items-center justify-between">
      <View className="flex-row items-center gap-2">
        <Icon name={icon} size={20} color={colors.primary} />
        <Text variant="headline-sm" accessibilityRole="header">
          {title}
        </Text>
      </View>
      {right ?? (note ? (
        <Text variant="label-md" weight="800" className="text-primary">
          {note}
        </Text>
      ) : null)}
    </View>
  );
}
