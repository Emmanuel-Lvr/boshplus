import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import type { AcademicProfile } from '@/academic/types';
import { pathInfo } from '@/academic/types';
import { getSubject } from '@/academic/subjects';
import { Col, Ms, Rise, Row, T } from '@/components/kit';
import { AnimatedOllie } from '@/components/ollie/AnimatedOllie';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { useMistakesStore } from '@/store/mistakes';
import type { Chat, TutorMode } from '@/store/tutor';
import { useTopicPractice } from '@/store/topicPractice';
import { useStreak, useUserStore } from '@/store/user';
import { ago, continueChat, daysToExam, greeting, mission } from '@/tutor/home';

import { quiet } from './quiet';
import { TutorButton } from './TutorButtons';

/** The two ways Ollie teaches (board "Professor Ollie"): explain it all, or hint and let the student think. */
const MODES: { id: TutorMode; name: string; short: string; art: ArtName; note: string }[] = [
  { id: 'direct', name: 'Explain', short: 'Start to finish', art: 'mode-direct', note: 'Ollie explains it clearly, start to finish.' },
  { id: 'guided', name: 'Guide me', short: 'Hints, you think', art: 'mode-guided', note: 'Ollie gives hints and lets you do the thinking.' },
];

/** Ways to start, each filling the message box so the student finishes the sentence. */
const STARTS: { title: string; note: string; art: ArtName; text: (subject?: string) => string }[] = [
  { title: 'Explain a topic', note: 'Any topic, your level', art: 'icon-explain', text: (s) => (s ? `Explain this ${s} topic: ` : 'Explain ') },
  { title: 'Quiz me', note: '5 quick questions', art: 'explore-quiz', text: (s) => `Quiz me with 5 quick ${s ? `${s} ` : ''}questions on ` },
  { title: 'Check my working', note: 'Type your steps', art: 'ask-solve', text: () => 'Check my working. The question: ' },
  { title: 'Plan my week', note: 'Fit study around school', art: 'study-plan', text: () => 'Plan my study week around school. I am free ' },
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
  const name = useUserStore((s) => s.name);
  const streak = useStreak();
  const history = useTopicPractice((s) => s.history);
  const mistakeItems = useMistakesStore((s) => s.items);
  // The reason is shown from the start: it is the student's own numbers, and it is what makes the suggestion believable.
  const [why, setWhy] = useState(true);
  const [dismissed, setDismissed] = useState(false);
  const topics = useMemo(() => Object.values(history), [history]);
  const today = useMemo(() => mission(profile, topics, Object.values(mistakeItems)), [profile, topics, mistakeItems]);
  const resume = useMemo(() => continueChat(chats), [chats]);
  const days = daysToExam(profile.examDate);
  const info = pathInfo(profile.path);
  const focus = subject ? getSubject(subject)?.name : undefined;
  const countdown = days !== null ? `${days} ${days === 1 ? 'day' : 'days'} to your ${info.short} exam${streak > 0 ? ` · ${streak}-day streak` : ''}` : '';
  const suggest = !!today && !dismissed;

  return (
    <View style={{ gap: 22, paddingTop: 4, paddingBottom: 20 }}>
      {/* Ollie waves hello, the countdown under it: the start of a new chat. */}
      <Rise>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <AnimatedOllie move={listening ? 'listening' : 'wave'} height={118} accessibilityLabel={listening ? undefined : 'Professor Ollie, your AI tutor'} />
          <T w="900" size={26} lh={32} center accessibilityRole="header" color={q.text} style={{ letterSpacing: -0.3 }}>
            {greeting(new Date().getHours(), name)}
          </T>
          <Row gap={6} style={{ justifyContent: 'center' }}>
            {countdown ? <ArtIcon name="exam-countdown" size={22} /> : null}
            <T k="sm" w="600" center color={q.sub}>
              {countdown || (focus ? `What shall we work on in ${focus}?` : 'What shall we work on?')}
            </T>
          </Row>
        </View>
      </Rise>

      <View accessibilityRole="radiogroup" accessibilityLabel="How Ollie helps" style={{ flexDirection: 'row', gap: 10 }}>
        {MODES.map((m) => {
          const on = m.id === mode;
          return (
            <Pressable key={m.id} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${m.name}. ${m.note}`} onPress={() => onMode(m.id)} style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: on ? 11.5 : 12, borderRadius: 18, borderWidth: on ? 2 : 1.5, borderColor: on ? q.accent : q.line, backgroundColor: on ? q.accentSoft : q.page }}>
                <ArtIcon name={m.art} size={36} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T w="800" size={15} lh={20} color={on ? q.accentInk : q.text} numberOfLines={1}>
                    {m.name}
                  </T>
                  <T k="sm" color={q.sub} numberOfLines={1}>
                    {m.short}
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
                    {today.source === 'start' ? 'A GOOD FIRST STEP' : "TODAY'S MISSION"}
                  </T>
                  <Pressable accessibilityRole="button" accessibilityLabel={why ? 'Hide the reason' : 'Why this?'} onPress={() => setWhy((v) => !v)} hitSlop={10}>
                    <T k="sm" w="700" color={q.sub}>
                      {why ? 'Hide' : 'Why?'}
                    </T>
                  </Pressable>
                </Row>
                <T w="800" size={17} lh={23} color={q.text}>
                  {`Shall we work on ${today.title}?`}
                </T>
                {why ? (
                  <T k="sm" lh={18} color={q.sub}>
                    {today.reason}
                  </T>
                ) : null}
              </View>
            </Row>
            <Row gap={8}>
              <TutorButton main flex label="Let’s go" trailing="arrow_forward" accessibilityLabel="Study this topic" onPress={() => onAsk(today.prompt, today.subjectId)} />
              <TutorButton label="Something else" icon="shuffle" onPress={() => setDismissed(true)} />
            </Row>
          </View>
        </Rise>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {STARTS.map((st) => (
          <Pressable key={st.title} accessibilityRole="button" accessibilityLabel={`${st.title}. ${st.note}`} onPress={() => onPrefill(st.text(focus))} style={{ width: '48.5%' }}>
            {({ pressed }) => (
              <View style={{ gap: 6, paddingVertical: 14, paddingHorizontal: 12, borderRadius: 18, backgroundColor: q.field, transform: [{ scale: pressed ? 0.97 : 1 }] }}>
                <ArtIcon name={st.art} size={36} />
                <View>
                  <T w="800" size={14} lh={19} color={q.text} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                    {st.title}
                  </T>
                  <T k="sm" color={q.sub} numberOfLines={1}>
                    {st.note}
                  </T>
                </View>
              </View>
            )}
          </Pressable>
        ))}
      </View>

      {resume ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Pick up where you left off: ${resume.title}`} onPress={() => onOpenChat(resume.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4, paddingHorizontal: 2 }}>
          <ArtIcon name="icon-saved" size={32} />
          <Col f1>
            <T k="sm" w="700" color={q.sub} numberOfLines={1}>
              {`Pick up where you left off · ${ago(resume.updatedAt)}`}
            </T>
            <T w="800" numberOfLines={1} color={q.text}>
              {resume.title || 'Your last chat'}
            </T>
          </Col>
          <Ms name="chevron_right" size={22} color={q.mute} />
        </Pressable>
      ) : null}
    </View>
  );
}
