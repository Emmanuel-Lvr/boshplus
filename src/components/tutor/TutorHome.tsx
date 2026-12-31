import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import type { AcademicProfile } from '@/academic/types';
import { pathInfo } from '@/academic/types';
import { getSubject } from '@/academic/subjects';
import { Col, Ms, Rise, Row, T } from '@/components/kit';
import { AnimatedOllie } from '@/components/ollie/AnimatedOllie';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { useT, type StringKey } from '@/i18n';
import { useMistakesStore } from '@/store/mistakes';
import type { Chat, TutorMode } from '@/store/tutor';
import { useTopicPractice } from '@/store/topicPractice';
import { useStreak, useUserStore } from '@/store/user';
import { ago, continueChat, daysToExam, greeting, mission } from '@/tutor/home';

import { quiet } from './quiet';
import { TutorButton } from './TutorButtons';

/** The two ways Ollie teaches (board "Professor Ollie"): explain it all, or hint and let the student think. */
const MODES: { id: TutorMode; name: StringKey; short: StringKey; art: ArtName; note: StringKey }[] = [
  { id: 'direct', name: 'tc.mode.explain', short: 'tc.mode.explainShort', art: 'mode-direct', note: 'tc.mode.explainNote' },
  { id: 'guided', name: 'tc.mode.guide', short: 'tc.mode.guideShort', art: 'mode-guided', note: 'tc.mode.guideNote' },
];

/** Ways to start, each filling the message box so the student finishes the sentence. */
const STARTS: { title: StringKey; note: StringKey; art: ArtName; text: StringKey; /** With the chosen subject named in it. */ textIn?: StringKey }[] = [
  { title: 'tc.go.topic', note: 'tc.go.topicNote', art: 'icon-explain', text: 'tc.go.topicFill', textIn: 'tc.go.topicFillIn' },
  { title: 'tc.go.quiz', note: 'tc.go.quizNote', art: 'explore-quiz', text: 'tc.go.quizFill', textIn: 'tc.go.quizFillIn' },
  { title: 'tc.go.check', note: 'tc.go.checkNote', art: 'ask-solve', text: 'tc.go.checkFill' },
  { title: 'tc.go.week', note: 'tc.go.weekNote', art: 'study-plan', text: 'tc.go.weekFill' },
];

/**
 * Professor Ollie's home, where an empty chat starts (board "Professor Ollie"): how Ollie should teach, a suggestion from the
 * student's own practice and mistakes said the way Ollie would say it, ways to start that fill the message box, and the chat to
 * pick up. Everything comes from this phone's real history; sections with nothing true to show are left out.
 */
export function TutorHome({
  profile,
  chats,
  subject,
  mode,
  listening,
  onMode,
  onAsk,
  onPrefill,
  onOpenChat,
}: {
  profile: AcademicProfile;
  chats: Chat[];
  /** The subject chosen for the next chat (a subject id), if any. */
  subject: string | undefined;
  mode: TutorMode;
  listening: boolean;
  onMode: (mode: TutorMode) => void;
  onAsk: (prompt: string, subjectId?: string | null) => void;
  /** Put the start of a question in the message box for the student to finish. */
  onPrefill: (text: string) => void;
  onOpenChat: (id: string) => void;
}) {
  const q = quiet();
  const t = useT();
  const name = useUserStore((s) => s.name);
  const streak = useStreak();
  const history = useTopicPractice((s) => s.history);
  const mistakeItems = useMistakesStore((s) => s.items);
  // The reason is shown from the start: it is the student's own numbers, and it is what makes the suggestion believable.
  const [why, setWhy] = useState(true);
  const [dismissed, setDismissed] = useState(false);
  const topics = useMemo(() => Object.values(history), [history]);
  const today = useMemo(() => mission(profile, topics, Object.values(mistakeItems), t), [profile, topics, mistakeItems, t]);
  const resume = useMemo(() => continueChat(chats), [chats]);
  const days = daysToExam(profile.examDate);
  const info = pathInfo(profile.path);
  const focus = subject ? getSubject(subject)?.name : undefined;
  const countdown = days !== null ? `${t(days === 1 ? 'tc.home.day' : 'tc.home.days', { n: days, exam: info.short })}${streak > 0 ? ` · ${t('tc.home.streak', { n: streak })}` : ''}` : '';
  const suggest = !!today && !dismissed;

  return (
    <View style={{ gap: 22, paddingTop: 4, paddingBottom: 20 }}>
      {/* Ollie waves hello, the countdown under it: the start of a new chat. */}
      <Rise>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <AnimatedOllie move={listening ? 'listening' : 'wave'} height={118} accessibilityLabel={listening ? undefined : t('tc.home.ollie')} />
          <T w="900" size={26} lh={32} center accessibilityRole="header" color={q.text} style={{ letterSpacing: -0.3 }}>
            {greeting(new Date().getHours(), name, t)}
          </T>
          <Row gap={6} style={{ justifyContent: 'center' }}>
            {countdown ? <ArtIcon name="exam-countdown" size={22} /> : null}
            <T k="sm" w="600" center color={q.sub}>
              {countdown || (focus ? t('tc.home.workIn', { subject: focus }) : t('tc.home.work'))}
            </T>
          </Row>
        </View>
      </Rise>

      <View accessibilityRole="radiogroup" accessibilityLabel={t('tc.home.how')} style={{ flexDirection: 'row', gap: 10 }}>
        {MODES.map((m) => {
          const on = m.id === mode;
          return (
            <Pressable key={m.id} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${t(m.name)}. ${t(m.note)}`} onPress={() => onMode(m.id)} style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: on ? 11.5 : 12, borderRadius: 18, borderWidth: on ? 2 : 1.5, borderColor: on ? q.accent : q.line, backgroundColor: on ? q.accentSoft : q.page }}>
                <ArtIcon name={m.art} size={36} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T w="800" size={15} lh={20} color={on ? q.accentInk : q.text} numberOfLines={1}>
                    {t(m.name)}
                  </T>
                  <T k="sm" color={q.sub} numberOfLines={1}>
                    {t(m.short)}
                  </T>
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>

      {suggest ? (
        <Rise>
          <View style={{ gap: 12, padding: 16, borderRadius: 22, borderWidth: 1.5, borderColor: q.line }}>
            <Row gap={12} top>
              <ArtIcon name={today.source === 'start' ? 'stage-starting' : 'plan-lesson'} size={48} />
              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <Row gap={6}>
                  <T k="tag" color={q.accent} style={{ flex: 1 }}>
                    {today.source === 'start' ? t('tc.mi.first') : t('tc.mi.today')}
                  </T>
                  <Pressable accessibilityRole="button" accessibilityLabel={why ? t('tc.mi.hideWhy') : t('tc.mi.showWhy')} onPress={() => setWhy((v) => !v)} hitSlop={10}>
                    <T k="sm" w="700" color={q.sub}>
                      {why ? t('tc.mi.hide') : t('tc.mi.why')}
                    </T>
                  </Pressable>
                </Row>
                <T w="800" size={17} lh={23} color={q.text}>
                  {t('tc.mi.ask', { title: today.title })}
                </T>
                {why ? (
                  <T k="sm" lh={18} color={q.sub}>
                    {today.reason}
                  </T>
                ) : null}
              </View>
            </Row>
            <Row gap={8}>
              <TutorButton main flex label={t('tc.mi.go')} trailing="arrow_forward" accessibilityLabel={t('tc.mi.goA11y')} onPress={() => onAsk(today.prompt, today.subjectId)} />
              <TutorButton label={t('tc.mi.other')} icon="shuffle" onPress={() => setDismissed(true)} />
            </Row>
          </View>
        </Rise>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {STARTS.map((st) => (
          <Pressable key={st.title} accessibilityRole="button" accessibilityLabel={`${t(st.title)}. ${t(st.note)}`} onPress={() => onPrefill(focus && st.textIn ? t(st.textIn, { subject: focus }) : t(st.text))} style={{ width: '48.5%' }}>
            {({ pressed }) => (
              <View style={{ gap: 6, paddingVertical: 14, paddingHorizontal: 12, borderRadius: 18, backgroundColor: q.field, transform: [{ scale: pressed ? 0.97 : 1 }] }}>
                <ArtIcon name={st.art} size={36} />
                <View>
                  <T w="800" size={14} lh={19} color={q.text} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                    {t(st.title)}
                  </T>
                  <T k="sm" color={q.sub} numberOfLines={1}>
                    {t(st.note)}
                  </T>
                </View>
              </View>
            )}
          </Pressable>
        ))}
      </View>

      {resume ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('tc.home.resumeA11y', { title: resume.title })} onPress={() => onOpenChat(resume.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4, paddingHorizontal: 2 }}>
          <ArtIcon name="icon-saved" size={32} />
          <Col f1>
            <T k="sm" w="700" color={q.sub} numberOfLines={1}>
              {`${t('tc.home.resume')} · ${ago(resume.updatedAt, undefined, t)}`}
            </T>
            <T w="800" numberOfLines={1} color={q.text}>
              {resume.title || t('tc.home.lastChat')}
            </T>
          </Col>
          <Ms name="chevron_right" size={22} color={q.mute} />
        </Pressable>
      ) : null}
    </View>
  );
}
