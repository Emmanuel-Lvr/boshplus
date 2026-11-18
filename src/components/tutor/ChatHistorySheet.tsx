import { Image } from 'expo-image';
import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useSheetSound } from '@/hooks/use-sound';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import type { Chat } from '@/store/tutor';
import { colors, FONT_SCALE_CAP } from '@/theme';

/** "14:05" today, "Yesterday", or "12 Oct". */
export function whenLabel(at: number, now: number, labels: { yesterday: string }): string {
  const day = (ms: number) => {
    const d = new Date(ms);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  };
  const days = Math.round((day(now) - day(at)) / 86_400_000);
  if (days <= 0) return new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (days === 1) return labels.yesterday;
  return new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short' });
}

function IconButton({ icon, label, onPress, tone }: { icon: string; label: string; onPress: () => void; tone?: 'danger' }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={onPress} className="h-9 w-9 items-center justify-center rounded-full">
      <Icon name={icon} size={19} color={tone === 'danger' ? colors.error : colors['on-surface-variant']} />
    </Pressable>
  );
}

function ChatRow({ chat, active, now, onOpen, onRename, onDelete }: { chat: Chat; active: boolean; now: number; onOpen: () => void; onRename: (title: string) => void; onDelete: () => void }) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(chat.title);
  const asked = chat.messages.filter((m) => m.role === 'user').length;

  const save = () => {
    onRename(draft);
    setEditing(false);
  };

  if (editing) {
    return (
      <View className="flex-row items-center gap-1 rounded-2xl bg-surface-container px-3 py-1.5">
        <TextInput maxFontSizeMultiplier={FONT_SCALE_CAP.input}
          autoFocus
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={save}
          maxLength={60}
          returnKeyType="done"
          selectTextOnFocus
          accessibilityLabel={t('tutor.rename')}
          className="min-w-0 flex-1 py-2 text-on-surface"
          style={{ fontFamily: 'NunitoSans_700Bold', fontSize: 15 }}
        />
        <IconButton icon="check" label={t('tutor.save')} onPress={save} />
        <IconButton icon="close" label={t('settings.cancel')} onPress={() => setEditing(false)} />
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`${chat.title || t('tutor.untitled')}. ${asked === 1 ? t('tutor.chatQuestion') : t('tutor.chatQuestions', { n: asked })}`}
      onPress={onOpen}
      className="flex-row items-center gap-3 rounded-2xl py-2 pl-3 pr-1"
      style={{ backgroundColor: active ? colors['primary-fixed'] : colors['surface-container-low'] }}
    >
      <Icon name={active ? 'check_circle' : 'chat_bubble'} size={22} color={active ? colors.primary : colors.outline} />
      <View className="min-w-0 flex-1">
        <Text variant="label-lg" weight="800" numberOfLines={1}>
          {chat.title || t('tutor.untitled')}
        </Text>
        <Text variant="label-sm" className="text-on-surface-variant" numberOfLines={1}>
          {asked === 1 ? t('tutor.chatQuestion') : t('tutor.chatQuestions', { n: asked })} · {whenLabel(chat.updatedAt, now, { yesterday: t('tutor.yesterday') })}
        </Text>
      </View>
      <IconButton
        icon="edit"
        label={t('tutor.rename')}
        onPress={() => {
          setDraft(chat.title);
          setEditing(true);
        }}
      />
      <IconButton icon="delete" label={t('tutor.deleteChat')} tone="danger" onPress={onDelete} />
    </Pressable>
  );
}

/** A bottom sheet with the student's saved chats: open one, rename it or delete it. Chats are saved automatically. */
export function ChatHistorySheet({
  visible,
  chats,
  activeId,
  now,
  onClose,
  onOpen,
  onRename,
  onDelete,
}: {
  visible: boolean;
  chats: Chat[];
  activeId: string | null | undefined;
  /** The time the sheet was opened, for "Yesterday" and the like. */
  now: number;
  onClose: () => void;
  onOpen: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
}) {
  useSheetSound(visible);
  const t = useT();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  const confirmDelete = (chat: Chat) =>
    Alert.alert(t('tutor.deleteChatTitle'), t('tutor.deleteChatBody'), [
      { text: t('settings.cancel'), style: 'cancel' },
      {
        text: t('tutor.deleteChat'),
        style: 'destructive',
        onPress: () => {
          haptic.warning();
          onDelete(chat.id);
        },
      },
    ]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View className="flex-1 justify-end" style={{ backgroundColor: 'rgba(20,20,43,0.5)' }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('voice.gotIt')} onPress={onClose} style={{ flex: 1 }} />
        <View className="rounded-t-[28px] bg-surface-container-lowest px-margin pt-3" style={{ paddingBottom: Math.max(insets.bottom, 16) + 8, boxShadow: '0 -12px 32px rgba(20,20,43,0.12)' }}>
          <View className="mb-3 h-1.5 w-10 self-center rounded-full bg-outline-variant" />
          <View className="mb-3 flex-row items-center justify-between">
            <Text variant="headline-sm">{t('tutor.history')}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('voice.gotIt')} onPress={onClose} hitSlop={8} className="h-9 w-9 items-center justify-center rounded-full bg-surface-container">
              <Icon name="close" size={20} color={colors['on-surface-variant']} />
            </Pressable>
          </View>
          {chats.length === 0 ? (
            <View className="items-center gap-2 py-8">
              <Image source={images.search} contentFit="contain" style={{ width: 80, height: 104 }} accessible={false} accessibilityIgnoresInvertColors />
              <Text variant="body-md" className="text-center text-on-surface-variant">
                {t('tutor.historyEmpty')}
              </Text>
            </View>
          ) : (
            <ScrollView style={{ maxHeight: height * 0.55 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 4 }}>
              {chats.map((chat) => (
                <ChatRow key={chat.id} chat={chat} active={chat.id === activeId} now={now} onOpen={() => onOpen(chat.id)} onRename={(title) => onRename(chat.id, title)} onDelete={() => confirmDelete(chat)} />
              ))}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}
