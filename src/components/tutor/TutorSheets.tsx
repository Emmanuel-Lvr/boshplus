import type { ReactNode } from 'react';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Image } from 'expo-image';

import { getSubject } from '@/academic/subjects';
import { images } from '@/assets';
import { Chip, Ms, Row, T, kp } from '@/components/kit';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { SheetIn } from '@/components/ui/motion';
import { useSheetSound } from '@/hooks/use-sound';
import { useT, type StringKey } from '@/i18n';
import type { TutorLevel, TutorMode } from '@/store/tutor';

import { quiet } from './quiet';
import { SubjectPic } from './SubjectMark';
import { TutorButton } from './TutorButtons';

function Sheet({ visible, title, onClose, children, avatar }: { visible: boolean; title: string; onClose: () => void; children: ReactNode; avatar?: boolean }) {
  useSheetSound(visible);
  const t = useT();
  // The height cap comes from the screen: a percentage would be of the sheet's own wrapper, which is only as tall as
  // the sheet, so the bottom of it (the Done button) would fall outside the panel.
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const q = quiet();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable accessibilityLabel={t('tc.close')} onPress={onClose} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: kp().scrim }}>
        <SheetIn>
          <Pressable accessibilityRole="none" onPress={() => {}} style={{ gap: 14, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: q.page, paddingHorizontal: 20, paddingTop: 10, maxHeight: height * 0.9, paddingBottom: Math.max(insets.bottom, 12) + 12 }}>
            <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 999, backgroundColor: q.line }} />
            <Row gap={10}>
              {avatar ? (
                <View style={{ width: 36, height: 36, borderRadius: 18, overflow: 'hidden', backgroundColor: q.bubble }}>
                  <Image source={images.tutorAvatar} contentFit="cover" contentPosition="top" style={{ width: '100%', height: '100%' }} accessibilityIgnoresInvertColors />
                </View>
              ) : null}
              <T w="900" size={20} lh={26} style={{ flex: 1 }} accessibilityRole="header" color={q.text}>
                {title}
              </T>
              <Pressable accessibilityRole="button" accessibilityLabel={t('tc.close')} onPress={onClose} hitSlop={6} style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: q.field }}>
                <Ms name="close" size={20} color={q.sub} />
              </Pressable>
            </Row>
            {children}
          </Pressable>
        </SheetIn>
      </Pressable>
    </Modal>
  );
}

const MODES: { id: TutorMode; title: StringKey; body: StringKey; art: ArtName }[] = [
  { id: 'guided', title: 'tc.mode.guide', body: 'tc.mode.guideBody', art: 'mode-guided' },
  { id: 'direct', title: 'tc.mode.explain', body: 'tc.mode.explainBody', art: 'mode-direct' },
];
const LEVELS: { id: TutorLevel; label: StringKey; art: ArtName }[] = [
  { id: 'simpler', label: 'tc.lv.simpler', art: 'level-easy' },
  { id: 'standard', label: 'tc.sh.myLevel', art: 'level-medium' },
  { id: 'challenge', label: 'tc.sh.challenge', art: 'level-boss' },
];

function Section({ children }: { children: string }) {
  return (
    <T k="tag" color={quiet().sub} style={{ marginTop: 6 }}>
      {children}
    </T>
  );
}

/** A choice card: picture, words, violet border when chosen. */
function Choice({ on, onPress, label, children, style }: { on: boolean; onPress: () => void; label: string; children: ReactNode; style?: object }) {
  const q = quiet();
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={onPress} style={style}>
      {({ pressed }) => (
        <View style={{ borderRadius: 18, borderWidth: on ? 2 : 1.5, borderColor: on ? q.accent : q.line, backgroundColor: on ? q.accentSoft : pressed ? q.field : q.page, padding: on ? 11.5 : 12 }}>{children}</View>
      )}
    </Pressable>
  );
}

/**
 * "Study with Ollie": which subject (only the student's own), how he teaches and how deep. Switching subject in a chat
 * that already has answers asks whether to start a new chat for it (nothing gets mixed) or carry on here.
 */
export function SubjectSheet({
  visible,
  subjects,
  current,
  chatHasAnswers,
  onClose,
  onChoose,
  mode,
  level,
  onTeach,
}: {
  visible: boolean;
  subjects: string[];
  current: string | undefined;
  chatHasAnswers: boolean;
  onClose: () => void;
  onChoose: (subject: string | undefined, newChat: boolean) => void;
  mode: TutorMode;
  level: TutorLevel;
  onTeach: (next: { mode?: TutorMode; level?: TutorLevel }) => void;
}) {
  const q = quiet();
  const t = useT();
  const [picked, setPicked] = useState<string | undefined | null>(null);
  const close = () => {
    setPicked(null);
    onClose();
  };
  const choose = (id: string | undefined) => {
    if (id === current) return setPicked(null);
    if (!chatHasAnswers) return onChoose(id, false);
    setPicked(id);
  };
  const row = (id: string | undefined) => {
    const s = id ? getSubject(id) : undefined;
    const on = id === current;
    const asking = picked !== null && picked === id;
    const name = s?.name ?? t('tc.sh.all');
    return (
      <View key={id ?? 'all'} style={{ gap: 8 }}>
        <Choice on={on || asking} label={name} onPress={() => choose(id)}>
          <Row gap={12} style={{ minHeight: 30 }}>
            <SubjectPic subjectId={id} size={30} />
            <T w="800" size={15} color={on ? q.accentInk : q.text} style={{ flex: 1 }} numberOfLines={1}>
              {name}
            </T>
            {on ? <Ms name="check_circle" fill size={22} color={q.accent} /> : null}
          </Row>
        </Choice>
        {asking ? (
          <View style={{ gap: 8, padding: 12, borderRadius: 16, backgroundColor: q.field }}>
            <T k="sm" color={q.sub}>
              {t('tc.sh.switch')}
            </T>
            <TutorButton main small icon="add_comment" label={s ? t('tc.sh.newIn', { subject: s.name }) : t('tc.sh.new')} onPress={() => (onChoose(id, true), close())} />
            <TutorButton small label={t('tc.sh.carryOn')} onPress={() => (onChoose(id, false), setPicked(null))} />
          </View>
        ) : null}
      </View>
    );
  };
  return (
    <Sheet visible={visible} title={t('tc.sh.title')} onClose={close} avatar>
      <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 4 }} keyboardShouldPersistTaps="handled">
        {/* Teaching style and level first: they are short, and a long subject list would push them out of sight. */}
        <Section>{t('tc.sh.how')}</Section>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 8 }}>
          {MODES.map((m) => (
            <Choice key={m.id} on={m.id === mode} label={`${t(m.title)}. ${t(m.body)}`} onPress={() => onTeach({ mode: m.id })} style={{ flex: 1 }}>
              <ArtIcon name={m.art} size={36} />
              <T w="800" size={15} lh={20} color={m.id === mode ? q.accentInk : q.text} style={{ marginTop: 6 }}>
                {t(m.title)}
              </T>
              <T k="sm" lh={17} color={q.sub}>
                {t(m.body)}
              </T>
            </Choice>
          ))}
        </View>

        <Section>{t('tc.sh.level')}</Section>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 8 }}>
          {LEVELS.map((l) => (
            <Choice key={l.id} on={l.id === level} label={t(l.label)} onPress={() => onTeach({ level: l.id })} style={{ flex: 1 }}>
              <View style={{ alignItems: 'center', gap: 4 }}>
                <ArtIcon name={l.art} size={32} />
                <T k="sm" w="800" center color={l.id === level ? q.accentInk : q.text} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                  {t(l.label)}
                </T>
              </View>
            </Choice>
          ))}
        </View>

        <Section>{t('tc.sh.subject')}</Section>
        {[undefined, ...subjects].map(row)}
        <T k="sm" color={q.mute}>
          {t('tc.sh.only')}
        </T>
      </ScrollView>
      <TutorButton main label={t('tc.sh.done')} onPress={close} />
    </Sheet>
  );
}

/** What is kept with the answer stays in English, whatever the student reads. */
const REASONS: { id: string; label: StringKey }[] = [
  { id: 'Too complicated', label: 'tc.fb.complicated' },
  { id: 'Not accurate', label: 'tc.fb.accurate' },
  { id: 'Not detailed enough', label: 'tc.fb.detail' },
  { id: 'Didn’t answer my question', label: 'tc.fb.offTopic' },
  { id: 'Other', label: 'tc.fb.other' },
];

/** After "Not helpful": what went wrong (optional), and a better answer straight away. */
export function FeedbackSheet({ visible, onClose, onSend }: { visible: boolean; onClose: () => void; onSend: (reason: string | undefined, simpler: boolean) => void }) {
  const t = useT();
  const [reason, setReason] = useState<string | undefined>();
  const done = (simpler: boolean) => {
    onSend(reason, simpler);
    setReason(undefined);
  };
  return (
    <Sheet visible={visible} title={t('tc.fb.title')} onClose={() => done(false)}>
      <Row gap={8} wrap>
        {REASONS.map((r) => {
          const on = r.id === reason;
          return <Chip key={r.id} label={t(r.label)} on={on} onPress={() => setReason(on ? undefined : r.id)} />;
        })}
      </Row>
      <TutorButton main label={t('tc.fb.simpler')} art="ask-breakdown" onPress={() => done(true)} />
      <TutorButton label={t('tutor.send')} onPress={() => done(false)} />
    </Sheet>
  );
}
