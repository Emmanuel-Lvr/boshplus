import type { ReactNode } from 'react';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getSubject } from '@/academic/subjects';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { SheetIn } from '@/components/ui/motion';
import { Btn, Chip, Col, IconBtn, K, KCard, Ms, Row, T, kp } from '@/components/kit';
import { SubjectMark } from '@/components/tutor/SubjectMark';
import { useSheetSound } from '@/hooks/use-sound';
import type { TutorLevel, TutorMode } from '@/store/tutor';
import { colors } from '@/theme';

function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  useSheetSound(visible);
  // The height cap comes from the screen: a percentage would be of the sheet's own wrapper, which is only as tall as
  // the sheet, so the bottom of it (the Done button) would fall outside the panel.
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: kp().scrim }}>
        <SheetIn>
          <Pressable accessibilityRole="none" onPress={() => {}} style={{ gap: 12, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: kp().card, paddingHorizontal: 20, paddingTop: 10, maxHeight: height * 0.88, paddingBottom: Math.max(insets.bottom, 12) + 12 }}>
            <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 999, backgroundColor: kp().field }} />
            <Row between>
              <T k="h3" style={{ flex: 1 }} accessibilityRole="header">
                {title}
              </T>
              <IconBtn solid icon="close" label="Close" onPress={onClose} />
            </Row>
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
  styleLabel,
  onStyle,
}: {
  visible: boolean;
  subjects: string[];
  current: string | undefined;
  chatHasAnswers: boolean;
  onClose: () => void;
  onChoose: (subject: string | undefined, newChat: boolean) => void;
  /** The current teaching style as words, and how to change it (a row at the bottom of the sheet). */
  styleLabel?: string;
  onStyle?: () => void;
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
      <View key={id ?? 'all'} style={{ gap: 8 }}>
        <KCard tight sel={on || asking} onPress={() => choose(id)} accessibilityRole="radio" accessibilityState={{ checked: on }}>
          <Row gap={12}>
            <SubjectMark subjectId={id} size={44} />
            <T w="800" style={{ flex: 1 }}>
              {s?.name ?? 'All my subjects'}
            </T>
            {on ? <Ms name="check_circle" fill size={24} color={K.blue} /> : null}
          </Row>
        </KCard>
        {asking ? (
          <KCard flat style={{ gap: 8 }}>
            <T k="sm" color={kp().sub}>
              This chat is about something else. How do you want to switch?
            </T>
            <Btn label={`Start a new ${s?.name ?? ''} chat`.replace('  ', ' ')} icon="add_comment" onPress={() => (onChoose(id, true), close())} />
            <Btn tone="soft" label="Carry on this chat" onPress={() => (onChoose(id, false), close())} />
          </KCard>
        ) : null}
      </View>
    );
  };
  return (
    <Sheet visible={visible} title="Study with Ollie in…" onClose={close}>
      <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 4 }} keyboardShouldPersistTaps="handled">
        {[undefined, ...subjects].map(row)}
        <T k="sm" center color={kp().sub} style={{ paddingTop: 4 }}>
          Only the subjects in your academic profile.
        </T>
        {onStyle ? (
          <KCard tight flat onPress={() => (close(), onStyle())} accessibilityRole="button" accessibilityLabel={`Teaching style: ${styleLabel}. Change`}>
            <Row gap={10}>
              <ArtIcon name="mode-guided" size={36} />
              <T k="lbl" style={{ flex: 1 }}>
                Teaching style
              </T>
              <T k="lbl" color={kp().sub}>
                {styleLabel}
              </T>
              <Ms name="chevron_right" color={kp().mute} />
            </Row>
          </KCard>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}

const MODES: { id: TutorMode; title: string; badge?: string; body: string; icon: string; color: string }[] = [
  { id: 'guided', title: 'Guided', body: 'A hint first, then you try a step. The full answer comes when you are stuck or ask.', icon: 'conversion_path', color: colors.tertiary },
  { id: 'direct', title: 'Direct', body: 'The worked answer straight away, kept short, then one quick check.', icon: 'bolt', color: colors.primary },
];
const LEVELS: { id: TutorLevel; label: string }[] = [
  { id: 'simpler', label: 'Simpler' },
  { id: 'standard', label: 'My level' },
  { id: 'challenge', label: 'Challenge me' },
];

/** How Ollie answers in this chat: Guided or Direct, and how deep. */
export function ModeSheet({ visible, mode, level, onClose, onChange }: { visible: boolean; mode: TutorMode; level: TutorLevel; onClose: () => void; onChange: (next: { mode?: TutorMode; level?: TutorLevel }) => void }) {
  return (
    <Sheet visible={visible} title="How should Ollie teach?" onClose={onClose}>
      <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
        {MODES.map((m) => {
          const on = m.id === mode;
          return (
            <KCard key={m.id} tight sel={on} onPress={() => onChange({ mode: m.id })} accessibilityRole="radio" accessibilityState={{ checked: on }}>
              <Row gap={12} top>
                <ArtIcon name={m.id === 'guided' ? 'mode-guided' : 'mode-direct'} size={44} />
                <Col f1 gap={2}>
                  <T w="800">{m.title}</T>
                  <T k="sm" color={kp().sub}>
                    {m.body}
                  </T>
                </Col>
                <Ms name={on ? 'radio_button_checked' : 'radio_button_unchecked'} size={24} color={on ? K.blue : kp().mute} />
              </Row>
            </KCard>
          );
        })}
      </View>
      <T k="lbl" color={kp().sub}>
        Level
      </T>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 4, borderRadius: 16, backgroundColor: kp().track, padding: 4 }}>
        {LEVELS.map((l) => {
          const on = l.id === level;
          return (
            <Pressable key={l.id} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onChange({ level: l.id })} style={{ height: 44, flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: on ? kp().card : 'transparent' }}>
              <T k="lbl" color={on ? kp().primary : kp().sub}>
                {l.label}
              </T>
            </Pressable>
          );
        })}
      </View>
      <Btn label="Done" onPress={onClose} />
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
      <Row gap={8} wrap>
        {REASONS.map((r) => {
          const on = r === reason;
          return <Chip key={r} label={r} on={on} onPress={() => setReason(on ? undefined : r)} />;
        })}
      </Row>
      <Btn tone="violet" label="Explain it more simply" icon="child_care" onPress={() => done(true)} />
      <Btn tone="ghost" label="Send" onPress={() => done(false)} />
    </Sheet>
  );
}
