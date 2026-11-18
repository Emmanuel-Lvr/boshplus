import { useMemo, useState } from 'react';
import { View } from 'react-native';

import type { AcademicProfile } from '@/academic/types';
import { pathInfo } from '@/academic/types';
import { getSubject } from '@/academic/subjects';
import { Btn, Col, Hero, Ico, K, KCard, LinkBtn, Ms, Rise, Row, T, kp, type Tone } from '@/components/kit';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { AnimatedOllie } from '@/components/ollie/AnimatedOllie';
import { tutorChipsFor } from '@/data/tutor';
import { useMistakesStore } from '@/store/mistakes';
import type { Chat } from '@/store/tutor';
import { useTopicPractice } from '@/store/topicPractice';
import { useStreak, useUserStore } from '@/store/user';
import { ago, continueChat, daysToExam, greeting, mission } from '@/tutor/home';

const STARTER_TONES: Tone[] = ['violet', 'blue', 'gold', 'mint'];
/** The starter tiles' pictures, by the icon each starter names: explain, quiz me, a past question, revise. */
const STARTER_ART: Record<string, ArtName | undefined> = { lightbulb: 'icon-explain', quiz: 'quest-questions', assignment: 'plan-paper', event_repeat: 'review-cards' };

/**
 * Professor Ollie's home, where an empty chat starts: a greeting, the student's level and exam countdown, today's
 * mission (from their own practice and mistakes), the chat to carry on, their subjects, and questions to start with for
 * the chosen subject. Everything comes from this phone's real history; sections with nothing true to show are left out.
 */
export function TutorHome({
  profile,
  language,
  chats,
  subject,
  listening,
  onAsk,
  onOpenChat,
}: {
  profile: AcademicProfile;
  language: 'en' | 'fr';
  chats: Chat[];
  /** The subject chosen for the next chat (a subject id), if any. */
  subject: string | undefined;
  listening: boolean;
  onAsk: (prompt: string, subjectId?: string | null) => void;
  onOpenChat: (id: string) => void;
}) {
  const name = useUserStore((s) => s.name);
  const streak = useStreak();
  const history = useTopicPractice((s) => s.history);
  const mistakeItems = useMistakesStore((s) => s.items);
  // The reason is shown from the start: it is the student's own numbers, and it is what makes the mission believable.
  const [why, setWhy] = useState(true);
  const topics = useMemo(() => Object.values(history), [history]);
  const today = useMemo(() => mission(profile, topics, Object.values(mistakeItems)), [profile, topics, mistakeItems]);
  const resume = useMemo(() => continueChat(chats), [chats]);
  const days = daysToExam(profile.examDate);
  const info = pathInfo(profile.path);
  const focus = subject ? getSubject(subject)?.name : undefined;
  // Starters for the chosen subject use the topic the student last practised in it, never a sample topic from elsewhere.
  const lastTopic = subject ? topics.filter((x) => x.subjectId === subject && x.total > 0).sort((x, y) => y.at - x.at)[0]?.title : undefined;
  const starters = tutorChipsFor(profile, language, focus, lastTopic);

  const p = kp();
  return (
    <View style={{ gap: 16, paddingBottom: 24 }}>
      {/* The one Ollie on this screen (the header has no avatar here), with what he would like to know. */}
      <Col gap={6} style={{ alignItems: 'center' }}>
        <AnimatedOllie move={listening ? 'listening' : 'wave'} height={128} accessibilityLabel={listening ? undefined : 'Professor Ollie, your AI tutor'} />
        <T k="h1" center accessibilityRole="header">
          What shall we work on?
        </T>
        <T k="sm" center color={p.sub}>
          {greeting(new Date().getHours(), name)}
          {days !== null ? ` · ${days} ${days === 1 ? 'day' : 'days'} to your ${info.short} exam${streak > 0 ? ` · ${streak}-day streak` : ''}` : ''}
        </T>
      </Col>

      {today ? (
        <Rise>
          <Hero style={{ gap: 10 }}>
            <T k="tag" color={K.gold}>
              {today.source === 'start' ? 'A GOOD FIRST STEP' : "TODAY'S LEARNING MISSION"}
            </T>
            <T k="h3" color="#ffffff">
              {today.title}
            </T>
            {why ? (
              <T k="sm" color={p.heroSub}>
                {today.reason}
              </T>
            ) : null}
            <Row gap={8}>
              <View style={{ flex: 1 }}>
                <Btn tone="gold" label="Study this topic" onPress={() => onAsk(today.prompt, today.subjectId)} />
              </View>
              <LinkBtn color="#ffffff" label={why ? 'Hide' : 'Why this?'} onPress={() => setWhy((v) => !v)} accessibilityLabel={why ? 'Hide' : 'Why this?'} />
            </Row>
          </Hero>
        </Rise>
      ) : null}

      {resume ? (
        <KCard tight onPress={() => onOpenChat(resume.id)} accessibilityLabel={`Continue: ${resume.title}`}>
          <Row gap={12}>
            <ArtIcon name="plan-catchup" size={36} />
            <Col f1>
              <T k="tag" color={p.sub} numberOfLines={1}>
                Continue{resume.subject ? ` · ${getSubject(resume.subject)?.name ?? ''}` : ''} · {ago(resume.updatedAt)}
              </T>
              <T w="800" numberOfLines={1}>
                {resume.title || 'Your last chat'}
              </T>
            </Col>
            <Ms name="chevron_right" color={p.mute} />
          </Row>
        </KCard>
      ) : null}

      <Col gap={10}>
        <T k="h3" accessibilityRole="header">
          {focus ? `Ask about ${focus}` : 'Ask Ollie'}
        </T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {starters.slice(0, 4).map((x, i) => (
            <View key={x.label} style={{ width: '47.5%', flexGrow: 1 }}>
              <KCard tight onPress={() => onAsk(x.prompt, subject ?? null)} accessibilityLabel={x.prompt} style={{ gap: 8, minHeight: 96 }}>
                {STARTER_ART[x.icon] ? <ArtIcon name={STARTER_ART[x.icon]!} size={44} /> : <Ico tone={STARTER_TONES[i % STARTER_TONES.length]} icon={x.icon} />}
                <T w="800">{x.label}</T>
              </KCard>
            </View>
          ))}
        </View>
      </Col>
    </View>
  );
}
