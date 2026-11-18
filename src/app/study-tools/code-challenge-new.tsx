import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { images } from '@/assets';
import { useCodeRunner } from '@/components/code/useCodeRunner';
import { Bob, Btn, Chip, Col, Foot, Ico, K, KCard, KPill, Ms, Row, T, kp, type Tone } from '@/components/kit';
import { ToolScreen } from '@/components/studytools/parts';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { ensureAiConsent } from '@/lib/consent';
import { haptic } from '@/lib/haptics';
import { fetchChallenge } from '@/lib/challenge';
import { useChallengeStore } from '@/studytools/code/challengeStore';
import { CHALLENGES, LANGUAGE_NAME, LEVEL_NAME, type ChallengeLanguage, type ChallengeLevel } from '@/studytools/code/challenges';
import { makeChallenge, type MakeStatus } from '@/studytools/code/generate';
import { PYTHON_DOWNLOAD_MB } from '@/studytools/code/runner';
import { useCodeStore } from '@/studytools/code/store';
import { topicsForLanguage } from '@/studytools/code/topics';

const LANGUAGES: ChallengeLanguage[] = ['python', 'javascript', 'cpp', 'sql'];

/** Ask Ollie for a new challenge: pick a language, a level and a topic, and one is written and checked for you. */
export default function NewChallengeScreen() {
  const [language, setLanguage] = useState<ChallengeLanguage>('python');
  const [level, setLevel] = useState<ChallengeLevel>(1);
  const topics = topicsForLanguage(language);
  const [topicId, setTopicId] = useState(topics[0].id);
  // The topic must belong to the language: switching language picks the first of its own.
  const topic = topics.find((t) => t.id === topicId) ?? topics[0];

  const p = kp();
  const LEVEL_ART = { 1: 'level-easy', 2: 'level-medium', 3: 'level-boss' } as const satisfies Record<ChallengeLevel, ArtName>;
  const LEVELS: { level: ChallengeLevel; icon: string; tone: Tone; body: string }[] = [
    { level: 1, icon: 'eco', tone: 'mint', body: 'One idea at a time' },
    { level: 2, icon: 'construction', tone: 'blue', body: 'Two ideas working together' },
    { level: 3, icon: 'swords', tone: 'rose', body: 'A small program from start to finish' },
  ];
  const step = (n: number, title: string) => (
    <Row gap={8}>
      <Ico size="sm" round fill="blue">
        <T k="lbl" color="#fff">
          {n}
        </T>
      </Ico>
      <T k="h3" accessibilityRole="header">
        {title}
      </T>
    </Row>
  );
  return (
    <ToolScreen
      title="New challenge"
      subtitle="Ollie writes one for you"
      tool="code"
      fallback="/study-tools/code-challenges"
      footer={
        <Foot style={{ gap: 10 }}>
          <Row gap={6} wrap>
            <KPill upper tone="blue" label={LANGUAGE_NAME[language]} />
            <KPill upper tone="blue" label={`Level ${level}`} />
            <KPill upper tone="blue" label={topic.name} />
            <KPill xp upper label="+10 XP when solved" />
          </Row>
          {/* Remounted per language: each language has its own runner, and the check runs in it. */}
          <Writer key={language} language={language} level={level} topicId={topic.id} />
        </Foot>
      }
    >
      <Col gap={20} style={{ paddingHorizontal: 16, paddingBottom: 24 }}>
        <KCard bg={p.violetBg} borderColor={K.violet} lipColor={K.violet}>
          <Row gap={12} top>
            <Bob>
              <Image source={images.tutor} contentFit="contain" style={{ width: 76, height: 76 }} accessibilityLabel="Professor Ollie" />
            </Bob>
            <Col gap={4} f1>
              <T k="h3" color={p.violetInk} accessibilityRole="header">
                Pick it, and I will write it
              </T>
              <T k="sm" color={p.sub}>
                I make the task, then run my own answer against its tests before I give it to you, so you never get a broken one.
              </T>
            </Col>
          </Row>
        </KCard>

        <Col gap={10}>
          {step(1, 'Language')}
          <Row gap={8} wrap>
            {LANGUAGES.map((l) => (
              <Chip
                key={l}
                label={LANGUAGE_NAME[l]}
                on={l === language}
                onPress={() => {
                  setLanguage(l);
                  setTopicId(topicsForLanguage(l)[0].id);
                }}
              />
            ))}
          </Row>
        </Col>

        <Col gap={10}>
          {step(2, 'Level')}
          <Col gap={8}>
            {LEVELS.map((o) => (
              <KCard key={o.level} tight sel={o.level === level} onPress={() => setLevel(o.level)} accessibilityRole="radio" accessibilityState={{ checked: o.level === level }} accessibilityLabel={`Level ${o.level}, ${LEVEL_NAME[o.level]}. ${o.body}`}>
                <Row gap={12}>
                  <ArtIcon name={LEVEL_ART[o.level]} size={48} />
                  <Col f1>
                    <T k="b" w="800">
                      {o.level} · {LEVEL_NAME[o.level]}
                    </T>
                    <T k="sm" color={p.sub}>
                      {o.body}
                    </T>
                  </Col>
                  {o.level === level ? <Ms name="check_circle" fill color={p.primary} /> : null}
                </Row>
              </KCard>
            ))}
          </Col>
        </Col>

        <Col gap={10}>
          {step(3, 'Topic')}
          <Row gap={8} wrap>
            {topics.map((x) => (
              <Chip key={x.id} label={x.name} on={x.id === topic.id} onPress={() => setTopicId(x.id)} />
            ))}
          </Row>
        </Col>
      </Col>
    </ToolScreen>
  );
}

function Writer({ language, level, topicId }: { language: ChallengeLanguage; level: ChallengeLevel; topicId: string }) {
  const router = useRouter();
  const pythonNoticeSeen = useCodeStore((s) => s.pythonNoticeSeen);
  const acknowledgePython = useCodeStore((s) => s.acknowledgePython);
  const runner = useCodeRunner(language, language !== 'python' || pythonNoticeSeen);
  const [busy, setBusy] = useState<MakeStatus | null>(null);
  const [attempt, setAttempt] = useState(1);
  const [message, setMessage] = useState<string | null>(null);

  const go = async () => {
    if (busy) return;
    setMessage(null);
    if (!(await ensureAiConsent())) {
      setMessage('I need your OK to use AI before I can write a challenge. You can allow it in Profile.');
      return;
    }
    const start = async () => {
      const store = useChallengeStore.getState();
      const avoid = [...store.generated, ...CHALLENGES].filter((c) => c.language === language).map((c) => c.title);
      setBusy('writing');
      const result = await makeChallenge({
        request: { language, level, topic: topicId, avoid },
        fetchCandidate: fetchChallenge,
        run: runner.run,
        onStatus: (status, n) => {
          setBusy(status);
          setAttempt(n);
        },
      });
      setBusy(null);
      if (result.ok) {
        haptic.success();
        useChallengeStore.getState().addGenerated(result.challenge);
        router.replace({ pathname: '/study-tools/code-challenge', params: { id: result.challenge.id } });
      } else {
        haptic.error();
        setMessage(result.reason === 'unsound' ? 'I wrote one, but my own answer did not pass its tests, so I threw it away. Please try again.' : result.message);
      }
    };
    if (language === 'python' && !pythonNoticeSeen) {
      Alert.alert('Download Python?', `Checking Python needs a one-time download of about ${PYTHON_DOWNLOAD_MB} MB from the internet. After that it stays on your phone.`, [
        { text: 'Not now', style: 'cancel' },
        {
          text: 'Download and write',
          onPress: () => {
            acknowledgePython();
            void start();
          },
        },
      ]);
      return;
    }
    await start();
  };

  const p = kp();
  return (
    <Col gap={10}>
      {runner.host}
      {busy ? (
        <Row gap={8} accessibilityLiveRegion="polite">
          <Ms name={busy === 'writing' ? 'edit' : 'task_alt'} size={20} color={p.violetInk} />
          <T k="sm" w="700" style={{ flex: 1 }}>
            {busy === 'writing' ? 'Ollie is writing your challenge...' : 'Checking it with its own answer...'}
            {attempt > 1 ? ' (second try)' : ''}
          </T>
        </Row>
      ) : null}
      {message ? (
        <View accessibilityRole="alert" style={{ borderRadius: 16, padding: 12, backgroundColor: p.roseBg }}>
          <T k="sm" w="700" color={p.roseInk}>
            {message}
          </T>
        </View>
      ) : null}
      <Btn tone={busy ? 'off' : 'violet'} icon={busy ? undefined : 'auto_awesome'} label={busy ? 'Working...' : 'Write me a challenge'} disabled={busy !== null} onPress={go} />
    </Col>
  );
}
