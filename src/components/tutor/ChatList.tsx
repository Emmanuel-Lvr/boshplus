import { useMemo, useState } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, View } from 'react-native';

import { getSubject } from '@/academic/subjects';
import { AnimatedOllie } from '@/components/ollie/AnimatedOllie';
import { images } from '@/assets';
import { Btn, Field, IconBtn, KCard, Ms, Row, SearchBox, T, kp } from '@/components/kit';
import { MascotImage } from '@/components/ollie/MascotImage';
import { t as now, useT, type StringKey, type Translate } from '@/i18n';
import type { Chat } from '@/store/tutor';
import { ago } from '@/tutor/home';

import { quiet } from './quiet';
import { SubjectPic } from './SubjectMark';
import { TutorButton } from './TutorButtons';

const GROUPS = ['Today', 'Yesterday', 'Previous 7 days', 'Previous 30 days', 'Older'] as const;
const GROUP_NAME: Record<(typeof GROUPS)[number], StringKey> = { Today: 'tc.ls.today', Yesterday: 'tutor.yesterday', 'Previous 7 days': 'tc.ls.week', 'Previous 30 days': 'tc.ls.month', Older: 'tc.ls.older' };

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
function snippet(chat: Chat, query: string, t: Translate): string | null {
  const word = query.toLowerCase().split(/\s+/).filter(Boolean)[0];
  if (!word) return null;
  for (const m of chat.messages) {
    const i = m.text.toLowerCase().indexOf(word);
    if (i !== -1) return `${m.role === 'user' ? t('tc.ls.you') : 'Ollie'}: …${m.text.slice(Math.max(0, i - 40), i + 70).replace(/\s+/g, ' ')}…`;
  }
  return null;
}

function confirm(title: string, body: string, action: string, run: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n\n${body}`)) run();
    return;
  }
  Alert.alert(title, body, [{ text: now('tc.ls.keep'), style: 'cancel' }, { text: action, style: 'destructive', onPress: run }]);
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
  const t = useT();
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
  const q = quiet();
  return (
    <View style={{ flex: 1, gap: 12 }}>
      <SearchBox
        value={query}
        onChangeText={setQuery}
        placeholder={t('tc.ls.search')}
        accessibilityLabel={t('tc.ls.searchA11y')}
        right={query ? <IconBtn icon="close" label={t('tc.ls.clear')} onPress={() => setQuery('')} /> : undefined}
      />
      {subjects.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 4 }} style={{ flexGrow: 0 }} accessibilityRole="tablist">
          {[null, ...subjects].map((s) => {
            const info = s ? getSubject(s) : undefined;
            const count = s ? chats.filter((c) => c.subject === s).length : chats.length;
            const on = s === subject;
            return (
              <Pressable key={s ?? 'all'} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t('tc.ls.count', { name: info?.name ?? t('tc.ls.all'), n: count })} onPress={() => setSubject(s)} style={{ height: 34, paddingHorizontal: 14, borderRadius: 17, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: on ? q.ink : q.page, borderWidth: on ? 0 : 1.5, borderColor: q.line }}>
                <T k="sm" w="800" color={on ? q.onInk : q.text}>
                  {info?.name ?? t('tc.ls.all')}
                </T>
                <T k="sm" w="700" color={on ? q.onInk : q.mute} style={{ opacity: on ? 0.7 : 1 }}>
                  {count}
                </T>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        {!chats.length ? (
          <View style={{ alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 40 }}>
            <AnimatedOllie move="wave" height={132} />
            <T k="h3" center>
              {t('tc.ls.none')}
            </T>
            <T center color={p.sub}>
              {t('tc.ls.noneBody')}
            </T>
            <TutorButton main label={t('tc.ls.first')} icon="edit_square" onPress={onNew} />
          </View>
        ) : !shown.length ? (
          <KCard flat style={{ alignItems: 'center', gap: 8 }}>
            <MascotImage source={images.thinking} contentFit="contain" style={{ width: 84, height: 90 }} accessible={false} />
            <T k="h3" center>
              {query ? t('tc.ls.nothing', { query }) : t('tc.ls.empty')}
            </T>
            <T k="sm" center color={p.sub}>
              {t('tc.ls.nothingBody')}
            </T>
          </KCard>
        ) : null}
        {grouped.map(([group, list]) => (
          <View key={group} style={{ gap: 2 }}>
            <T k="tag" color={q.sub} style={{ paddingTop: 2, paddingBottom: 4 }}>
              {t(GROUP_NAME[group]).toUpperCase()}
            </T>
            {list.map((c) => {
              const s = c.subject ? getSubject(c.subject) : undefined;
              const on = c.id === activeId;
              const hit = query ? snippet(c, query, t) : null;
              return (
                <Pressable
                  key={c.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityHint={t('tc.ls.hold')}
                  onPress={() => onOpen(c.id)}
                  onLongPress={() => manage(c)}
                  style={{ minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, paddingVertical: 8, paddingLeft: 10, paddingRight: 2, backgroundColor: on ? q.accentSoft : 'transparent' }}
                >
                  <SubjectPic subjectId={c.subject} size={34} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T w="800" numberOfLines={1} color={on ? q.accentInk : q.text}>
                      {c.title || t('tc.ls.chat')}
                    </T>
                    <T k="sm" color={q.sub} numberOfLines={hit ? 2 : 1}>
                      {hit ?? [s?.name ?? t('library.allSubjects'), ago(c.updatedAt, Date.now(), t)].join(' · ')}
                    </T>
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('tc.ls.manage', { title: c.title })} hitSlop={4} onPress={() => manage(c)} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                    <Ms name="more_horiz" size={22} color={q.mute} />
                  </Pressable>
                </Pressable>
              );
            })}
          </View>
        ))}
      </ScrollView>
      <Modal visible={!!editing} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <Pressable accessibilityLabel={t('tc.close')} onPress={() => setEditing(null)} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: p.scrim }}>
          <Pressable accessibilityRole="none" onPress={() => {}} style={{ gap: 12, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: p.card, paddingHorizontal: 20, paddingBottom: 32, paddingTop: 10 }}>
            <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 999, backgroundColor: p.field }} />
            <T k="h3" numberOfLines={1}>
              {editing?.title || t('tc.ls.chat')}
            </T>
            {renaming ? (
              <Row gap={8}>
                <Field value={name} onChangeText={(v) => setName(v.slice(0, 60))} style={{ flex: 1 }} accessibilityLabel={t('tc.ls.name')} autoFocus />
                <Btn
                  label={t('tutor.save')}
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
                <Btn tone="soft" icon="edit" label={t('tc.ls.rename')} onPress={() => setRenaming(true)} />
                <Btn
                  tone="danger"
                  icon="delete"
                  label={t('tutor.deleteChat')}
                  onPress={() => {
                    const chat = editing;
                    setEditing(null);
                    if (chat) confirm(t('tutor.deleteChatTitle'), t('tc.ls.deleteBody', { n: chat.messages.length }), t('tc.ls.delete'), () => onDelete(chat.id));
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
