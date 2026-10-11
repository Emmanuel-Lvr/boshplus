import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { images } from '@/assets';
import { useCodeRunner } from '@/components/code/useCodeRunner';
import { Chips, ToolScreen } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { ensureAiConsent } from '@/lib/consent';
import { haptic } from '@/lib/haptics';
import { fetchChallenge } from '@/lib/challenge';
import { useChallengeStore } from '@/studytools/code/challengeStore';
import { CHALLENGES, LANGUAGE_NAME, LEVEL_NAME, type ChallengeLanguage, type ChallengeLevel } from '@/studytools/code/challenges';
import { makeChallenge, type MakeStatus } from '@/studytools/code/generate';
import { PYTHON_DOWNLOAD_MB } from '@/studytools/code/runner';
import { useCodeStore } from '@/studytools/code/store';
import { topicsForLanguage } from '@/studytools/code/topics';
import { colors } from '@/theme';

const LANGUAGES: ChallengeLanguage[] = ['python', 'javascript', 'cpp', 'sql'];

/** Ask Ollie for a new challenge: pick a language, a level and a topic, and one is written and checked for you. */
export default function NewChallengeScreen() {
  const [language, setLanguage] = useState<ChallengeLanguage>('python');
  const [level, setLevel] = useState<ChallengeLevel>(1);
  const topics = topicsForLanguage(language);
  const [topicId, setTopicId] = useState(topics[0].id);
  // The topic must belong to the language: switching language picks the first of its own.
  const topic = topics.find((t) => t.id === topicId) ?? topics[0];

  return (
    <ToolScreen title="New challenge" subtitle="Ollie writes one for you" tool="code" fallback="/study-tools/code-challenges">
      <View className="gap-space-lg px-gutter pb-space-xl">
        <View className="flex-row items-center gap-space-sm rounded-3xl p-space-md" style={{ backgroundColor: colors['tertiary-fixed'], boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
          <Image source={images.tutor} contentFit="contain" style={{ width: 72, height: 86 }} accessibilityLabel="Professor Ollie" />
          <View className="min-w-0 flex-1 gap-1">
            <Text variant="headline-sm" weight="900" style={{ color: colors['on-tertiary-fixed'] }}>
              Pick it, and I will write it
            </Text>
            <Text variant="body-sm" style={{ color: colors['on-tertiary-fixed'] }}>
              I make the task, then run my own answer against its tests before I give it to you, so you never get a broken one.
            </Text>
          </View>
        </View>

        <View className="gap-space-sm">
          <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
            Language
          </Text>
          <Chips
            options={LANGUAGES.map((l) => ({ id: l, label: LANGUAGE_NAME[l] }))}
            value={language}
            onChange={(l) => {
              setLanguage(l);
              setTopicId(topicsForLanguage(l)[0].id);
            }}
            label="Language"
          />
        </View>

        <View className="gap-space-sm">
          <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
            Level
          </Text>
          <Chips options={([1, 2, 3] as ChallengeLevel[]).map((l) => ({ id: String(l), label: `${l} · ${LEVEL_NAME[l]}` }))} value={String(level)} onChange={(v) => setLevel(Number(v) as ChallengeLevel)} label="Level" />
        </View>

        <View className="gap-space-sm">
          <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
            Topic
          </Text>
          <Chips options={topics.map((t) => ({ id: t.id, label: t.name }))} value={topic.id} onChange={setTopicId} label="Topic" />
        </View>

        {/* Remounted per language: each language has its own runner, and the check runs in it. */}
        <Writer key={language} language={language} level={level} topicId={topic.id} />
      </View>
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

  return (
    <View className="gap-space-sm">
      {runner.host}
      {busy ? (
        <View className="flex-row items-center gap-2 rounded-2xl p-space-md" style={{ backgroundColor: colors['surface-container'] }}>
          <Icon name={busy === 'writing' ? 'edit' : 'task_alt'} size={22} color={colors.tertiary} />
          <Text variant="body-md" weight="700" className="flex-1">
            {busy === 'writing' ? 'Ollie is writing your challenge...' : 'Checking it with its own answer...'}
            {attempt > 1 ? ' (second try)' : ''}
          </Text>
        </View>
      ) : null}
      {message ? (
        <View className="rounded-2xl p-space-md" style={{ backgroundColor: colors['error-container'] }}>
          <Text variant="body-sm" style={{ color: colors['on-error-container'] }}>
            {message}
          </Text>
        </View>
      ) : null}
      <TactileButton label={busy ? 'Working...' : 'Write me a challenge'} tone="success" size="lg" leadingIcon={busy ? undefined : 'auto_awesome'} labelWeight="900" disabled={busy !== null} onPress={go} />
    </View>
  );
}
