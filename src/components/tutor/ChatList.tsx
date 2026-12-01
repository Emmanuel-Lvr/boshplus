import { useMemo, useState } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, View } from 'react-native';

import { getSubject } from '@/academic/subjects';
import { AnimatedOllie } from '@/components/ollie/AnimatedOllie';
import { Btn, Chip, Field, IconBtn, K, KCard, Row, SearchBox, T, kp } from '@/components/kit';
import { SubjectMark } from '@/components/tutor/SubjectMark';
import type { Chat } from '@/store/tutor';
import { images } from '@/assets';
import { MascotImage } from '@/components/ollie/MascotImage';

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
  // The dialog opens as a short menu; the name field (and its keyboard) only appears once Rename is chosen.
  const [renaming, setRenaming] = useState(false);
  const subjects = useMemo(() => [...new Set(chats.map((c) => c.subject).filter((s): s is string => !!s))], [chats]);
  const shown = useMemo(() => chats.filter((c) => (!subject || c.subject === subject) && matches(c, query)), [chats, subject, query]);
  const grouped = useMemo(() => GROUPS.map((g) => [g, shown.filter((c) => groupOf(c.updatedAt) === g)] as const).filter(([, list]) => list.length), [shown]);

  const manage = (chat: Chat) => {
    setName(chat.title);
    setRenaming(false);
    setEditing(chat);
  };

  const p = kp();
  return (
    <View style={{ flex: 1, gap: 12 }}>
      <SearchBox
        value={query}
        onChangeText={setQuery}
        placeholder="Search titles, questions and answers"
        accessibilityLabel="Search your chats"
        right={query ? <IconBtn icon="close" label="Clear search" onPress={() => setQuery('')} /> : undefined}
      />
      {subjects.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 4 }} style={{ flexGrow: 0 }} accessibilityRole="tablist">
          {[null, ...subjects].map((s) => {
            const info = s ? getSubject(s) : undefined;
            const count = s ? chats.filter((c) => c.subject === s).length : chats.length;
            return <Chip key={s ?? 'all'} label={`${info?.name ?? 'All'} · ${count}`} on={s === subject} onPress={() => setSubject(s)} />;
          })}
        </ScrollView>
      ) : null}
      <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        {!chats.length ? (
          <View style={{ alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 40 }}>
            <AnimatedOllie move="wave" height={132} />
            <T k="h3" center>
              No chats yet
            </T>
            <T center color={p.sub}>
              Your conversations with Ollie are kept here, by subject.
            </T>
            <Btn label="Ask your first question" onPress={onNew} />
          </View>
        ) : !shown.length ? (
          <KCard flat style={{ alignItems: 'center', gap: 8 }}>
            <MascotImage source={images.thinking} contentFit="contain" style={{ width: 84, height: 90 }} accessible={false} />
            <T k="h3" center>
              {query ? `Nothing about "${query}" yet` : 'No chats here'}
            </T>
            <T k="sm" center color={p.sub}>
              Ask Ollie now and it will be here next time.
            </T>
          </KCard>
        ) : null}
        {grouped.map(([group, list]) => (
          <View key={group} style={{ gap: 8 }}>
            <T k="tag" color={p.sub} style={{ paddingTop: 4 }}>
              {group.toUpperCase()}
            </T>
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
                  style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, paddingVertical: 8, paddingLeft: 12, paddingRight: 4, borderWidth: 1.5, backgroundColor: on ? p.tint : p.card, borderColor: on ? K.blue : p.line, boxShadow: `0 3px 0 0 ${on ? K.blue : p.line}` }}
                >
                  <SubjectMark subjectId={c.subject} size={40} fallback="forum" />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T w="800" numberOfLines={1}>
                      {c.title || 'Chat'}
                    </T>
                    <T k="sm" color={p.sub} numberOfLines={hit ? 2 : 1}>
                      {hit ?? [s?.name, c.mode === 'direct' ? 'Direct' : 'Guided', `${c.messages.filter((m) => !m.error).length} messages`].filter(Boolean).join(' · ')}
                    </T>
                  </View>
                  <IconBtn icon="more_vert" label={`Rename or delete ${c.title}`} onPress={() => manage(c)} />
                </Pressable>
              );
            })}
          </View>
        ))}
      </ScrollView>
      <Modal visible={!!editing} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <Pressable accessibilityLabel="Close" onPress={() => setEditing(null)} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: p.scrim }}>
          <Pressable accessibilityRole="none" onPress={() => {}} style={{ gap: 12, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: p.card, paddingHorizontal: 20, paddingBottom: 32, paddingTop: 10 }}>
            <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 999, backgroundColor: p.field }} />
            <T k="h3" numberOfLines={1}>
              {editing?.title || 'Chat'}
            </T>
            {renaming ? (
              <Row gap={8}>
                <Field value={name} onChangeText={(v) => setName(v.slice(0, 60))} style={{ flex: 1 }} accessibilityLabel="Chat name" autoFocus />
                <Btn
                  label="Save"
                  sm
                  disabled={!name.trim()}
                  onPress={() => {
                    if (editing) onRename(editing.id, name);
                    setEditing(null);
                  }}
                />
              </Row>
            ) : (
              <>
                <Btn tone="soft" icon="edit" label="Rename" onPress={() => setRenaming(true)} />
                <Btn
                  tone="danger"
                  icon="delete"
                  label="Delete chat"
                  onPress={() => {
                    const chat = editing;
                    setEditing(null);
                    if (chat) confirm('Delete this chat?', `Its ${chat.messages.length} messages are deleted from this phone, and from your backup when backup is on. Cards you saved from it stay.`, 'Delete', () => onDelete(chat.id));
                  }}
                />
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
