import { useMemo, useState } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';

import { getSubject } from '@/academic/subjects';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import type { Chat } from '@/store/tutor';
import { colors, FONT_SCALE_CAP, subjects as subjectColors } from '@/theme';

const tint = (key: string | undefined) => (key && (subjectColors as Record<string, { color: string }>)[key]?.color) || colors.primary;

const GROUPS = ['Today', 'Yesterday', 'Previous 7 days', 'Previous 30 days', 'Older'] as const;

/** Which date group a chat falls in, from its last message. */
export function groupOf(at: number, now: number = Date.now()): (typeof GROUPS)[number] {
  const day = (t: number) => {
    const d = new Date(t);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  };
  const days = Math.round((day(now) - day(at)) / 86_400_000);
  return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : days <= 7 ? 'Previous 7 days' : days <= 30 ? 'Previous 30 days' : 'Older';
}

/** True when the chat's title, subject or any message mentions every word of the search. */
export function matches(chat: Chat, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = [chat.title, chat.subject ? getSubject(chat.subject)?.name : '', ...chat.messages.filter((m) => !m.error).map((m) => m.text)].join(' ').toLowerCase();
  return words.every((w) => hay.includes(w));
}

/** The words around the first match, for the result row. */
function snippet(chat: Chat, query: string): string | null {
  const word = query.toLowerCase().split(/\s+/).filter(Boolean)[0];
  if (!word) return null;
  for (const m of chat.messages) {
    const i = m.text.toLowerCase().indexOf(word);
    if (i !== -1) return `${m.role === 'user' ? 'You' : 'Ollie'}: …${m.text.slice(Math.max(0, i - 40), i + 70).replace(/\s+/g, ' ')}…`;
  }
  return null;
}

function confirm(title: string, body: string, action: string, run: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n\n${body}`)) run();
    return;
  }
  Alert.alert(title, body, [{ text: 'Keep it', style: 'cancel' }, { text: action, style: 'destructive', onPress: run }]);
}

/**
 * Saved chats with Ollie: search (titles, questions and answers), a filter per subject, grouped by date, newest first.
 * Press and hold a chat (or its "more" button) to rename or delete it.
 */
export function ChatList({
  chats,
  activeId,
  onOpen,
  onRename,
  onDelete,
  onNew,
}: {
  chats: Chat[];
  activeId: string | null | undefined;
  onOpen: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onNew: () => void;
}) {
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState<string | null>(null);
  const [editing, setEditing] = useState<Chat | null>(null);
  const [name, setName] = useState('');
  const subjects = useMemo(() => [...new Set(chats.map((c) => c.subject).filter((s): s is string => !!s))], [chats]);
  const shown = useMemo(() => chats.filter((c) => (!subject || c.subject === subject) && matches(c, query)), [chats, subject, query]);
  const grouped = useMemo(() => GROUPS.map((g) => [g, shown.filter((c) => groupOf(c.updatedAt) === g)] as const).filter(([, list]) => list.length), [shown]);

  const manage = (chat: Chat) => {
    setName(chat.title);
    setEditing(chat);
  };

  return (
    <View className="flex-1 gap-3">
      <View className="h-12 flex-row items-center gap-2 rounded-2xl border border-outline-variant bg-surface-container-lowest pl-3 pr-1">
        <Icon name="search" size={22} color={colors['on-surface-variant']} />
        <TextInput
          maxFontSizeMultiplier={FONT_SCALE_CAP.input}
          value={query}
          onChangeText={setQuery}
          placeholder="Search titles, questions and answers"
          placeholderTextColor={colors.outline}
          className="flex-1 text-on-surface"
          style={{ fontSize: 15 }}
          accessibilityLabel="Search your chats"
        />
        {query ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')} className="h-11 w-11 items-center justify-center">
            <Icon name="close" size={20} color={colors['on-surface-variant']} />
          </Pressable>
        ) : null}
      </View>

      {subjects.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2" style={{ flexGrow: 0 }} accessibilityRole="tablist">
          {[null, ...subjects].map((s) => {
            const on = s === subject;
            const info = s ? getSubject(s) : undefined;
            const count = s ? chats.filter((c) => c.subject === s).length : chats.length;
            return (
              <Pressable
                key={s ?? 'all'}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => setSubject(s)}
                className="h-10 justify-center rounded-full px-3.5"
                style={{ backgroundColor: on ? colors['primary-container'] : colors['surface-container-lowest'], borderWidth: on ? 0 : 1, borderColor: colors['outline-variant'] }}
              >
                <Text variant="label-md" weight={on ? '900' : '800'} style={{ color: on ? '#ffffff' : colors['on-surface'] }}>
                  {info?.name ?? 'All'} · {count}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      <ScrollView contentContainerClassName="gap-2 pb-6" keyboardShouldPersistTaps="handled">
        {!chats.length ? (
          <View className="items-center gap-2 rounded-[20px] border border-outline-variant bg-surface-container-lowest p-5">
            <Icon name="forum" size={36} color={colors.primary} />
            <Text variant="headline-sm" className="text-center text-on-surface">
              No chats yet
            </Text>
            <Text variant="body-sm" className="text-center text-on-surface-variant">
              Your conversations with Ollie are kept here, by subject.
            </Text>
            <TactileButton label="Ask your first question" size="sm" onPress={onNew} />
          </View>
        ) : !shown.length ? (
          <View className="items-center gap-2 rounded-[20px] border border-outline-variant bg-surface-container-lowest p-5">
            <Icon name="search_off" size={36} color={colors.outline} />
            <Text variant="headline-sm" className="text-center text-on-surface">
              {query ? `Nothing about "${query}" yet` : 'No chats here'}
            </Text>
            <Text variant="body-sm" className="text-center text-on-surface-variant">
              Ask Ollie now and it will be here next time.
            </Text>
          </View>
        ) : null}
        {grouped.map(([group, list]) => (
          <View key={group} className="gap-2">
            <Text variant="label-md" weight="900" className="pt-1 tracking-widest text-on-surface-variant">
              {group.toUpperCase()}
            </Text>
            {list.map((c) => {
              const s = c.subject ? getSubject(c.subject) : undefined;
              const on = c.id === activeId;
              const hit = query ? snippet(c, query) : null;
              return (
                <Pressable
                  key={c.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityHint="Press and hold to rename or delete"
                  onPress={() => onOpen(c.id)}
                  onLongPress={() => manage(c)}
                  className="flex-row items-center gap-2.5 rounded-2xl bg-surface-container-lowest py-2.5 pl-3 pr-1"
                  style={{ borderWidth: on ? 2 : 1, borderColor: on ? colors.primary : colors['outline-variant'] }}
                >
                  <View className="h-9 w-9 items-center justify-center rounded-xl bg-surface-container">
                    <Icon name={s?.icon ?? 'forum'} size={20} color={tint(s?.key)} />
                  </View>
                  <View className="min-w-0 flex-1">
                    <Text variant="body-md" weight="900" className="text-on-surface" numberOfLines={1}>
                      {c.title || 'Chat'}
                    </Text>
                    <Text variant="body-sm" className="text-on-surface-variant" numberOfLines={hit ? 2 : 1}>
                      {hit ?? [s?.name, c.mode === 'direct' ? 'Direct' : 'Guided', `${c.messages.filter((m) => !m.error).length} messages`].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Rename or delete ${c.title}`} onPress={() => manage(c)} className="h-11 w-11 items-center justify-center">
                    <Icon name="more_vert" size={20} color={colors['on-surface-variant']} />
                  </Pressable>
                </Pressable>
              );
            })}
          </View>
        ))}
      </ScrollView>

      <Modal visible={!!editing} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <Pressable accessibilityLabel="Close" onPress={() => setEditing(null)} className="flex-1 justify-end" style={{ backgroundColor: 'rgba(25,25,48,0.55)' }}>
          <Pressable accessibilityRole="none" onPress={() => {}} className="gap-3 rounded-t-[28px] bg-surface px-4 pb-8 pt-4">
            <Text variant="label-md" weight="800" className="text-on-surface-variant">
              Name
            </Text>
            <View className="flex-row gap-2">
              <TextInput
                maxFontSizeMultiplier={FONT_SCALE_CAP.input}
                value={name}
                onChangeText={(v) => setName(v.slice(0, 60))}
                className="h-12 flex-1 rounded-2xl border-2 border-primary-container px-3 text-on-surface"
                style={{ fontSize: 16 }}
                accessibilityLabel="Chat name"
                autoFocus
              />
              <TactileButton
                label="Save"
                size="md"
                disabled={!name.trim()}
                onPress={() => {
                  if (editing) onRename(editing.id, name);
                  setEditing(null);
                }}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                const chat = editing;
                setEditing(null);
                if (chat) confirm('Delete this chat?', `Its ${chat.messages.length} messages are deleted from this phone, and from your backup when backup is on. Cards you saved from it stay.`, 'Delete', () => onDelete(chat.id));
              }}
              className="h-12 flex-row items-center justify-center gap-2 rounded-2xl bg-error-container"
            >
              <Icon name="delete" size={20} color={colors['on-error-container']} />
              <Text variant="label-lg" weight="900" style={{ color: colors['on-error-container'] }}>
                Delete chat
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
