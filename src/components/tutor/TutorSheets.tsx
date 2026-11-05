import type { ReactNode } from 'react';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';

import { getSubject } from '@/academic/subjects';
import { SheetIn } from '@/components/ui/motion';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import type { TutorLevel, TutorMode } from '@/store/tutor';
import { colors, subjects as subjectColors } from '@/theme';

const tint = (key: string | undefined) => (key && (subjectColors as Record<string, { color: string }>)[key]?.color) || colors.primary;

function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable accessibilityLabel="Close" onPress={onClose} className="flex-1 justify-end" style={{ backgroundColor: 'rgba(25,25,48,0.55)' }}>
        <SheetIn>
          <Pressable accessibilityRole="none" onPress={() => {}} className="max-h-[85%] gap-3 rounded-t-[28px] bg-surface px-4 pb-8 pt-3">
            <View className="h-[5px] w-10 self-center rounded-full bg-outline-variant" />
            <View className="flex-row items-center">
              <Text variant="headline-sm" className="flex-1 text-on-surface" accessibilityRole="header">
                {title}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} className="h-11 w-11 items-center justify-center rounded-full bg-surface-container">
                <Icon name="close" size={22} color={colors['on-surface']} />
              </Pressable>
            </View>
            {children}
          </Pressable>
        </SheetIn>
      </Pressable>
    </Modal>
  );
}

/**
 * Which subject Ollie works on. Only the student's own subjects. Switching in a chat that already has answers asks
 * whether to start a new chat for it (nothing gets mixed) or carry on here.
 */
export function SubjectSheet({
  visible,
  subjects,
  current,
  chatHasAnswers,
  onClose,
  onChoose,
}: {
  visible: boolean;
  subjects: string[];
  current: string | undefined;
  chatHasAnswers: boolean;
  onClose: () => void;
  onChoose: (subject: string | undefined, newChat: boolean) => void;
}) {
  const [picked, setPicked] = useState<string | undefined | null>(null);
  const close = () => {
    setPicked(null);
    onClose();
  };
  const choose = (id: string | undefined) => {
    if (id === current) return close();
    if (!chatHasAnswers) {
      onChoose(id, false);
      return close();
    }
    setPicked(id);
  };
  const row = (id: string | undefined) => {
    const s = id ? getSubject(id) : undefined;
    const on = id === current;
    const asking = picked !== null && picked === id;
    return (
      <View key={id ?? 'all'} className="gap-2">
        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ checked: on }}
          onPress={() => choose(id)}
          className="min-h-14 flex-row items-center gap-3 rounded-2xl bg-surface-container-lowest px-3 py-2"
          style={{ borderWidth: on || asking ? 2 : 1, borderColor: on || asking ? tint(s?.key) : colors['outline-variant'] }}
        >
          <View className="h-10 w-10 items-center justify-center rounded-xl bg-surface-container">
            <Icon name={s?.icon ?? 'apps'} size={22} color={tint(s?.key)} />
          </View>
          <Text variant="body-lg" weight="900" className="flex-1 text-on-surface">
            {s?.name ?? 'All my subjects'}
          </Text>
          {on ? <Icon name="check_circle" size={24} color={colors.primary} /> : null}
        </Pressable>
        {asking ? (
          <View className="gap-2 rounded-2xl border border-outline-variant bg-surface-container-lowest p-3">
            <Text variant="body-sm" className="text-on-surface-variant">
              This chat is about something else. How do you want to switch?
            </Text>
            <TactileButton label={`Start a new ${s?.name ?? ''} chat`.replace('  ', ' ')} leadingIcon="add_comment" size="md" fullWidth onPress={() => (onChoose(id, true), close())} />
            <Pressable accessibilityRole="button" onPress={() => (onChoose(id, false), close())} className="h-11 items-center justify-center rounded-xl bg-surface-container">
              <Text variant="label-lg" weight="900" className="text-primary">
                Carry on this chat
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    );
  };
  return (
    <Sheet visible={visible} title="Study with Ollie in…" onClose={close}>
      <ScrollView contentContainerClassName="gap-2" keyboardShouldPersistTaps="handled">
        {[undefined, ...subjects].map(row)}
        <Text variant="body-sm" className="pt-1 text-center text-on-surface-variant">
          Only the subjects in your academic profile.
        </Text>
      </ScrollView>
    </Sheet>
  );
}

const MODES: { id: TutorMode; title: string; badge?: string; body: string; icon: string; color: string }[] = [
  { id: 'guided', title: 'Guided', badge: 'Best for learning', body: 'Ollie explains the idea, gives hints, asks you to try a step and checks you understood. The full answer comes when you are stuck or ask.', icon: 'conversion_path', color: colors.tertiary },
  { id: 'direct', title: 'Direct', body: 'The worked answer straight away, kept short, then one quick check. Good for definitions and revising the night before.', icon: 'bolt', color: colors.primary },
];
const LEVELS: { id: TutorLevel; label: string }[] = [
  { id: 'simpler', label: 'Simpler' },
  { id: 'standard', label: 'My level' },
  { id: 'challenge', label: 'Challenge me' },
];

/** How Ollie answers in this chat: Guided or Direct, and how deep. */
export function ModeSheet({ visible, mode, level, onClose, onChange }: { visible: boolean; mode: TutorMode; level: TutorLevel; onClose: () => void; onChange: (next: { mode?: TutorMode; level?: TutorLevel }) => void }) {
  return (
    <Sheet visible={visible} title="How should Ollie answer?" onClose={onClose}>
      <Text variant="body-sm" className="text-on-surface-variant">
        For this chat. You can change it at any time.
      </Text>
      <View accessibilityRole="radiogroup" className="gap-2.5">
        {MODES.map((m) => {
          const on = m.id === mode;
          return (
            <Pressable
              key={m.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => onChange({ mode: m.id })}
              className="flex-row items-start gap-3 rounded-[20px] bg-surface-container-lowest p-3.5"
              style={{ borderWidth: on ? 2 : 1, borderColor: on ? m.color : colors['outline-variant'], boxShadow: on ? `0 3px 0 0 ${m.color}` : undefined }}
            >
              <View className="h-11 w-11 items-center justify-center rounded-2xl bg-surface-container">
                <Icon name={m.icon} size={24} color={m.color} />
              </View>
              <View className="flex-1 gap-1">
                <View className="flex-row flex-wrap items-center gap-2">
                  <Text variant="body-lg" weight="900" className="text-on-surface">
                    {m.title}
                  </Text>
                  {m.badge ? (
                    <View className="rounded-full bg-tertiary-fixed px-2 py-0.5">
                      <Text variant="label-md" weight="900" style={{ color: colors['on-tertiary-fixed'] }}>
                        {m.badge}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text variant="body-sm" className="text-on-surface-variant">
                  {m.body}
                </Text>
              </View>
              <Icon name={on ? 'radio_button_checked' : 'radio_button_unchecked'} size={24} color={on ? m.color : colors.outline} />
            </Pressable>
          );
        })}
      </View>
      <Text variant="label-md" weight="900" className="tracking-widest text-on-surface-variant">
        LEVEL OF EXPLANATION
      </Text>
      <View accessibilityRole="radiogroup" className="flex-row gap-1 rounded-2xl bg-surface-container p-1">
        {LEVELS.map((l) => {
          const on = l.id === level;
          return (
            <Pressable key={l.id} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onChange({ level: l.id })} className={`h-11 flex-1 items-center justify-center rounded-xl ${on ? 'bg-surface-container-lowest' : ''}`}>
              <Text variant="label-md" weight={on ? '900' : '800'} style={{ color: on ? colors.primary : colors['on-surface-variant'] }}>
                {l.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <TactileButton label="Done" fullWidth onPress={onClose} />
    </Sheet>
  );
}

const REASONS = ['Too complicated', 'Not accurate', 'Not detailed enough', "Didn't answer my question", 'Other'];

/** After "Not helpful": what went wrong (optional), and a better answer straight away. */
export function FeedbackSheet({ visible, onClose, onSend }: { visible: boolean; onClose: () => void; onSend: (reason: string | undefined, simpler: boolean) => void }) {
  const [reason, setReason] = useState<string | undefined>();
  const done = (simpler: boolean) => {
    onSend(reason, simpler);
    setReason(undefined);
  };
  return (
    <Sheet visible={visible} title="Thanks. What went wrong?" onClose={() => done(false)}>
      <View className="flex-row flex-wrap gap-2">
        {REASONS.map((r) => {
          const on = r === reason;
          return (
            <Pressable
              key={r}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => setReason(on ? undefined : r)}
              className="h-10 justify-center rounded-full px-3.5"
              style={{ borderWidth: on ? 2 : 1, borderColor: on ? colors.primary : colors['outline-variant'], backgroundColor: on ? colors['primary-fixed'] : colors['surface-container-lowest'] }}
            >
              <Text variant="label-md" weight={on ? '900' : '800'} style={{ color: on ? colors['on-primary-fixed'] : colors['on-surface'] }}>
                {r}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <TactileButton label="Explain it more simply" leadingIcon="child_care" fullWidth onPress={() => done(true)} />
      <Pressable accessibilityRole="button" onPress={() => done(false)} className="h-11 items-center justify-center">
        <Text variant="label-lg" weight="900" className="text-on-surface-variant">
          Send
        </Text>
      </Pressable>
    </Sheet>
  );
}
