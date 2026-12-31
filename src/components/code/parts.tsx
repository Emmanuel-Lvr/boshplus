import { Image } from 'expo-image';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text as RNText, TextInput, View } from 'react-native';

import { languageLogos } from '@/assets';
import { Btn, KPill, T, fill, kp, tint, type Fill } from '@/components/kit';
import { Icon } from '@/components/ui/Icon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useSettingsStore } from '@/store/settings';
import type { SymbolKey } from '@/studytools/code/edit';
import type { LanguageId, LanguageInfo } from '@/studytools/code/languages';
import { keyName } from '@/studytools/code/words';
import { FONT_SCALE_CAP } from '@/theme';

import { MONO } from './CodeEditor';

/** The colour pair for a language tile. */
export function languageColors(accent: LanguageInfo['accent']): { bg: string; fg: string } {
  return tint(accent === 'primary' ? 'blue' : accent === 'amber' ? 'orange' : accent === 'rose' ? 'rose' : accent === 'mint' ? 'mint' : 'violet');
}

const LANG_TILE: Record<LanguageId, { text: string; fill: Fill }> = {
  python: { text: 'Py', fill: 'blue' },
  javascript: { text: 'JS', fill: 'gold' },
  web: { text: '</>', fill: 'orange' },
  c: { text: 'C', fill: 'ink' },
  cpp: { text: 'C++', fill: 'violet' },
  sql: { text: 'SQL', fill: 'mint' },
};

/** A language's tile: its short name in code type on its own colour (Py on blue, JS on gold…). */
export function LanguageLogo({ language, size = 48 }: { language: LanguageId; size?: number }) {
  // The language's real logo (assets/images/languages); the lettered tile only if one is ever missing.
  const logo = (languageLogos as Partial<Record<LanguageId, number>>)[language];
  if (logo) return <Image source={logo} contentFit="contain" style={{ width: size, height: size, flexShrink: 0 }} accessible={false} accessibilityIgnoresInvertColors />;
  const look = LANG_TILE[language];
  const c = fill(look.fill);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no" style={{ width: size, height: size, borderRadius: Math.round(size * 0.29), backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      <RNText maxFontSizeMultiplier={1} style={{ fontFamily: MONO, fontWeight: '900', fontSize: Math.round(size * (look.text.length > 2 ? 0.27 : 0.31)), color: c.fg }}>
        {look.text}
      </RNText>
    </View>
  );
}

/** The colour a language's name is written in (the tag above an example). */
export function languageInk(language: LanguageId): string {
  const p = kp();
  return language === 'python' ? p.primary : language === 'javascript' ? p.goldInk : language === 'web' ? p.orangeInk : language === 'cpp' ? p.violetInk : language === 'sql' ? p.mintInk : p.sub;
}

/** A small pill with an optional icon. */
export function Pill({ label, icon, bg, fg }: { label: string; icon?: string; bg: string; fg: string; weight?: '700' | '800' | '900' }) {
  return <KPill label={label} icon={icon} bg={bg} fg={fg} />;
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
  const t = useT();
  const lang = useSettingsStore((x) => x.language);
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
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: kp().bg, borderTopWidth: 1.5, borderTopColor: kp().line, paddingVertical: 6 }}>
      <View style={{ flexDirection: 'row', paddingLeft: 4 }}>
        {round('undo', t('tl.code.key.undo'), onUndo, canUndo, kp().text)}
        {round('redo', t('tl.code.key.redo'), onRedo, canRedo, kp().text)}
      </View>
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 4, gap: 6, alignItems: 'center' }}>
        {keys.map((k) => (
          <Pressable
            key={k.label + k.insert}
            accessibilityRole="button"
            accessibilityLabel={t('tl.code.key', { name: keyName(k.name, lang) })}
            onPress={() => {
              haptic.select();
              onKey(k);
            }}
            style={{ minWidth: 40, height: 36, paddingHorizontal: 10, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: kp().card, borderWidth: 1.5, borderColor: kp().line, boxShadow: `0 2px 0 0 ${kp().line}` }}
          >
            <RNText style={{ fontFamily: MONO, fontSize: 14, fontWeight: '700', color: kp().text }}>{k.label}</RNText>
          </Pressable>
        ))}
      </ScrollView>
      <View style={{ paddingRight: 4 }}>{round('keyboard_hide', t('tl.code.done'), onDone, true, kp().primary)}</View>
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
  const t = useT();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable accessibilityLabel={t('tl.code.menu.close')} onPress={onClose} style={{ flex: 1, backgroundColor: kp().scrim, justifyContent: 'flex-end' }}>
        <Pressable onPress={() => {}} style={{ backgroundColor: kp().card, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 10, paddingBottom: 28, paddingHorizontal: 12 }}>
          <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 999, backgroundColor: kp().field, marginBottom: 8 }} />
          {title ? (
            <T k="h3" style={{ paddingHorizontal: 12, paddingBottom: 6 }}>
              {title}
            </T>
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
              <Icon name={item.icon} size={22} color={item.destructive ? kp().roseInk : kp().sub} />
              <T k="b" w="800" color={item.destructive ? kp().roseInk : kp().text}>
                {item.label}
              </T>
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
  confirmLabel,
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
  confirmLabel?: string;
  error?: string | null;
  onSubmit: (value: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [value, setValue] = useState(initial);
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Pressable accessibilityLabel={t('tl.code.menu.close')} onPress={onClose} style={{ flex: 1, backgroundColor: kp().scrim, justifyContent: 'center', padding: 24 }}>
        <Pressable onPress={() => {}} style={{ backgroundColor: kp().card, borderRadius: 22, padding: 20, gap: 12 }}>
          <T k="h3">{title}</T>
          <TextInput maxFontSizeMultiplier={FONT_SCALE_CAP.input}
            value={value}
            onChangeText={setValue}
            placeholder={placeholder}
            placeholderTextColor={kp().mute}
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            selectTextOnFocus
            returnKeyType="done"
            onSubmitEditing={() => onSubmit(value)}
            accessibilityLabel={title}
            style={{ height: 52, borderRadius: 16, borderWidth: 1.5, borderColor: kp().field, paddingHorizontal: 14, backgroundColor: kp().card, color: kp().text, fontSize: 15 }}
          />
          {error ? (
            <T k="sm" color={kp().roseInk}>
              {error}
            </T>
          ) : null}
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
            <Btn sm tone="ghost" label={t('tl.code.cancel')} onPress={onClose} />
            <Btn sm label={confirmLabel ?? t('tl.code.save')} onPress={() => onSubmit(value)} />
          </View>
        </Pressable>
      </Pressable>
    </KeyboardAvoidingView>
  );
}
