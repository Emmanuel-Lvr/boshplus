import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import type { AcademicProfile } from '@/academic/types';
import { pathInfo } from '@/academic/types';
import { getSubject } from '@/academic/subjects';
import { Col, K, KCard, Ms, Rise, Row, T, kp } from '@/components/kit';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { AnimatedOllie } from '@/components/ollie/AnimatedOllie';
import { useMistakesStore } from '@/store/mistakes';
import type { Chat, TutorMode } from '@/store/tutor';
import { useTopicPractice } from '@/store/topicPractice';
import { useStreak, useUserStore } from '@/store/user';
import { ago, continueChat, daysToExam, greeting, mission } from '@/tutor/home';

/** The two ways Ollie teaches (board "Professor Ollie"): explain it all, or hint and let the student think. */
const MODES: { id: TutorMode; name: string; art: ArtName; note: string }[] = [
  { id: 'direct', name: 'Explain', art: 'mode-direct', note: 'Ollie explains it clearly, start to finish.' },
  { id: 'guided', name: 'Guide me', art: 'mode-guided', note: 'Ollie gives hints and lets you do the thinking.' },
];

/** Ways to start, each filling the message box so the student finishes the sentence. */
const STARTS: { title: string; note: string; art: ArtName; text: (subject?: string) => string }[] = [
  { title: 'Explain a topic', note: 'Any topic, your level', art: 'icon-explain', text: (s) => (s ? `Explain this ${s} topic: ` : 'Explain ') },
  { title: 'Quiz me', note: '5 quick questions', art: 'quest-questions', text: (s) => `Quiz me with 5 quick ${s ? `${s} ` : ''}questions on ` },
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
  const p = kp();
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
  const current = MODES.find((m) => m.id === mode) ?? MODES[1];
  const countdown = days !== null ? `${days} ${days === 1 ? 'day' : 'days'} to your ${info.short} exam${streak > 0 ? ` · ${streak}-day streak` : ''}` : '';
  const suggest = !!today && !dismissed;

  return (
    <View style={{ gap: 18, paddingBottom: 24 }}>
      <Col gap={8}>
        <View accessibilityRole="radiogroup" accessibilityLabel="How Ollie helps" style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 999, backgroundColor: p.halo }}>
          {MODES.map((m) => {
            const on = m.id === mode;
            return (
              <Pressable
                key={m.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${m.name}. ${m.note}`}
                onPress={() => onMode(m.id)}
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, borderRadius: 999, backgroundColor: on ? p.card : 'transparent', boxShadow: on ? '0 3px 0 0 #d6c8ff' : undefined }}
              >
                <ArtIcon name={m.art} size={26} />
                <T w="900" size={14} color={on ? p.violetInk : p.sub}>
                  {m.name}
                </T>
              </Pressable>
            );
          })}
        </View>
        <T k="sm" center color={p.sub}>
          {current.note}
        </T>
      </Col>

      {/* Ollie speaks first: hello, the countdown, and one suggestion from the student's own record. */}
      <Rise>
        <Row gap={10} style={{ alignItems: 'flex-end' }}>
          <AnimatedOllie move={listening ? 'listening' : 'wave'} height={64} accessibilityLabel={listening ? undefined : 'Professor Ollie, your AI tutor'} />
          <View style={{ flex: 1, gap: 8, padding: 14, borderRadius: 20, borderBottomLeftRadius: 6, backgroundColor: p.card, boxShadow: `0 3px 0 0 ${p.line}` }}>
            <Col>
              <T k="b" w="900" accessibilityRole="header">
                {`${greeting(new Date().getHours(), name)}!`}
              </T>
              {countdown ? (
                <T k="sm" color={p.sub}>
                  {countdown}
                </T>
              ) : null}
            </Col>
            {suggest ? (
              <>
                <T k="tag" color={p.violetInk}>
                  {today.source === 'start' ? 'A GOOD FIRST STEP' : "TODAY'S LEARNING MISSION"}
                </T>
                <T k="b">
                  {'Shall we work on '}
                  <T k="b" w="900">
                    {today.title}
                  </T>
                  ?
                </T>
                {why ? (
                  <T k="sm" color={p.sub}>
                    {today.reason}
                  </T>
                ) : null}
                <Row gap={8} wrap>
                  <KCard tight bg={K.violet} borderColor={K.violet} lipColor="#5b32c9" onPress={() => onAsk(today.prompt, today.subjectId)} accessibilityLabel="Study this topic" style={{ paddingVertical: 8, paddingHorizontal: 14 }}>
                    <T w="900" size={14} color="#ffffff">
                      Yes, let’s go
                    </T>
                  </KCard>
                  <KCard tight onPress={() => setDismissed(true)} accessibilityLabel="Something else" style={{ paddingVertical: 8, paddingHorizontal: 14 }}>
                    <T w="900" size={14} color={p.violetInk}>
                      Something else
                    </T>
                  </KCard>
                  <Pressable accessibilityRole="button" accessibilityLabel={why ? 'Hide' : 'Why this?'} onPress={() => setWhy((v) => !v)} style={{ justifyContent: 'center', minHeight: 40, paddingHorizontal: 6 }}>
                    <T k="sm" w="800" color={p.sub}>
                      {why ? 'Hide' : 'Why this?'}
                    </T>
                  </Pressable>
                </Row>
              </>
            ) : (
              <T k="b">{focus ? `What shall we work on in ${focus}?` : 'What shall we work on?'}</T>
            )}
          </View>
        </Row>
      </Rise>

      <Col gap={10}>
        <T k="tag" color={p.sub}>
          {suggest ? 'OR START WITH' : 'START WITH'}
        </T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {STARTS.map((s) => (
            <View key={s.title} style={{ width: '48.5%' }}>
              <KCard tight onPress={() => onPrefill(s.text(focus))} accessibilityLabel={`${s.title}. ${s.note}`} style={{ gap: 6, minHeight: 112 }}>
                <ArtIcon name={s.art} size={40} />
                <T w="900" size={15} lh={19}>
                  {s.title}
                </T>
                <T k="sm" color={p.sub} numberOfLines={1}>
                  {s.note}
                </T>
              </KCard>
            </View>
          ))}
        </View>
      </Col>

      {resume ? (
        <Col gap={10}>
          <T k="tag" color={p.sub}>
            PICK UP A CHAT
          </T>
          <KCard tight onPress={() => onOpenChat(resume.id)} accessibilityLabel={`Continue: ${resume.title}`}>
            <Row gap={12}>
              <ArtIcon name="plan-catchup" size={36} />
              <Col f1>
                <T w="800" numberOfLines={1}>
                  {resume.title || 'Your last chat'}
                </T>
                <T k="sm" color={p.sub} numberOfLines={1}>
                  {`${resume.subject ? `${getSubject(resume.subject)?.name ?? ''} · ` : ''}${ago(resume.updatedAt)}`}
                </T>
              </Col>
              <Ms name="chevron_right" color={p.mute} />
            </Row>
          </KCard>
        </Col>
      ) : null}
    </View>
  );
}
