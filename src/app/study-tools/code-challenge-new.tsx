import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View, type ScrollViewInstance } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { images, languageLogos } from '@/assets';
import { useCodeRunner } from '@/components/code/useCodeRunner';
import { Btn, KPill, Ms, Row, T } from '@/components/kit';
import { Computer } from '@/components/tools/code/Computer';
import { Mono } from '@/components/tools/code/parts';
import { PythonDownload, usePythonAgreed } from '@/components/tools/code/PythonDownload';
import { ChipRow, Head, OllieSays, Quiet, ToolPage, ToolSeg } from '@/components/tools/ToolKit';
import { Reveal, SlideUp } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { fetchChallenge } from '@/lib/challenge';
import { ensureAiConsent } from '@/lib/consent';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import { useSettingsStore } from '@/store/settings';
import { useChallengeStore } from '@/studytools/code/challengeStore';
import { CHALLENGES, LANGUAGE_NAME, type Challenge, type ChallengeLanguage, type ChallengeLevel } from '@/studytools/code/challenges';
import { makeChallenge, type MakeStatus } from '@/studytools/code/generate';
import { useCodeStore } from '@/studytools/code/store';
import { topicsForLanguage } from '@/studytools/code/topics';
import { codeTopic, levelName, testName } from '@/studytools/code/words';

const LANGS: ChallengeLanguage[] = ['python', 'javascript', 'cpp', 'sql'];
const LEVELS: ChallengeLevel[] = [1, 2, 3];
const COMPUTER = 226;

/** Ollie writes a new task, solves it, and only then prints it for the student. */
export default function NewTask() {
  const params = useLocalSearchParams<{ language?: string }>();
  const [language, setLanguage] = useState<ChallengeLanguage>(() => LANGS.find((l) => l === params.language) ?? 'python');
  const [level, setLevel] = useState<ChallengeLevel>(1);
  // A new desk for each language: its runner is the one that checks the task.
  return <Desk key={language} language={language} onLanguage={setLanguage} level={level} onLevel={setLevel} />;
}

/** Ollie at the keyboard; the picture bobs while Ollie types. */
function Typing({ busy }: { busy: boolean }) {
  const calm = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (busy && !calm) v.value = withRepeat(withSequence(withTiming(1, { duration: 140 }), withTiming(0, { duration: 140 })), -1);
    else v.value = 0;
    return () => cancelAnimation(v);
  }, [busy, calm, v]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: -4 * v.value }, { rotate: `${-1.5 * v.value}deg` }] }));
  return (
    <Animated.View style={anim}>
      <Image source={images.coding} contentFit="contain" style={{ width: 98, height: 130 }} accessible={false} accessibilityIgnoresInvertColors />
    </Animated.View>
  );
}

const Tick = ({ label, index }: { label: string; index: number }) => (
  <Reveal index={index} step={350}>
    <Row gap={9} style={{ minHeight: 36 }}>
      <Ms name="check_circle" fill size={25} color="#4ade80" />
      <T size={16} lh={21} w="800" color="#ffffff" maxFontSizeMultiplier={1.15} style={{ flex: 1 }}>
        {label}
      </T>
    </Row>
  </Reveal>
);

/** The finished task, printed out from behind the computer a line at a time. */
function Paper({ task }: { task: Challenge }) {
  const t = useT();
  const calm = useReducedMotion();
  const lang = useSettingsStore((s) => s.language);
  const [height, setHeight] = useState(0);
  const v = useSharedValue(calm ? 1 : 0);
  useEffect(() => {
    if (height > 0 && !calm) v.value = withDelay(900, withTiming(1, { duration: 1000, easing: Easing.steps(9, false) }));
  }, [calm, height, v]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: (v.value - 1) * (height + 10) }], opacity: height > 0 || v.value === 1 ? 1 : 0 }));
  const test = task.tests[0];
  return (
    <View style={{ marginHorizontal: 8, marginTop: -4, overflow: 'hidden', paddingBottom: 6 }}>
      <Animated.View onLayout={(e) => setHeight(e.nativeEvent.layout.height)} style={anim}>
        <View style={{ borderBottomLeftRadius: 18, borderBottomRightRadius: 18, paddingTop: 22, paddingHorizontal: 18, paddingBottom: 18, backgroundColor: '#ffffff', boxShadow: '0 5px 0 0 #cbbdf6' }}>
          <Row between gap={10}>
            <T size={15} lh={20} w="800" color="#4b4b66">
              {levelName(task.level, lang)}
            </T>
            <KPill xp label="+10 XP" accessibilityLabel={t('tl.xpA11y', { n: 10 })} />
          </Row>
          <T size={23} lh={29} w="900" color="#191930" accessibilityRole="header" style={{ marginTop: 6 }}>
            {task.title}
          </T>
          <T size={16} lh={23} w="700" color="#191930" style={{ marginTop: 6 }}>
            {task.brief}
          </T>
          <View style={{ marginTop: 14, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: '#f3efff' }}>
            <Mono size={15} color="#191930" lines={3}>
              {testName(test, lang)}
            </Mono>
            <Mono size={15} color="#0c5f2c" lines={6}>
              {test.expected}
            </Mono>
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

function Desk({ language, onLanguage, level, onLevel }: { language: ChallengeLanguage; onLanguage: (l: ChallengeLanguage) => void; level: ChallengeLevel; onLevel: (l: ChallengeLevel) => void }) {
  const router = useRouter();
  const t = useT();
  const lang = useSettingsStore((s) => s.language);
  const topics = topicsForLanguage(language);
  const [topic, setTopic] = useState(topics[0].id);
  const pythonAgreed = usePythonAgreed();
  const acknowledgePython = useCodeStore((s) => s.acknowledgePython);
  const runner = useCodeRunner(language, language !== 'python' || pythonAgreed);
  const [status, setStatus] = useState<{ step: MakeStatus; attempt: number } | null>(null);
  const [task, setTask] = useState<Challenge | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [download, setDownload] = useState(false);
  const scroller = useRef<ScrollViewInstance>(null);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  const write = async () => {
    const store = useChallengeStore.getState();
    const avoid = [...store.generated, ...CHALLENGES].filter((c) => c.language === language).map((c) => c.title);
    setTask(null);
    setTrouble(null);
    setStatus({ step: 'writing', attempt: 1 });
    scroller.current?.scrollTo({ y: 0, animated: true });
    const result = await makeChallenge({
      request: { language, level, topic, avoid, ...(lang === 'fr' ? { french: true } : {}) },
      fetchCandidate: fetchChallenge,
      run: runner.run,
      onStatus: (step, attempt) => {
        if (here.current) setStatus({ step, attempt });
      },
    });
    // Kept even if the student has left: it was written for them.
    if (result.ok) useChallengeStore.getState().addGenerated(result.challenge);
    if (!here.current) return;
    setStatus(null);
    if (result.ok) {
      haptic.success();
      playEvent('sheet.open');
      setTask(result.challenge);
    } else {
      haptic.error();
      playEvent('action.failed');
      setTrouble(result.reason === 'unsound' ? t('tl.code.nw.unsound') : result.reason === 'offline' ? t('tl.code.nw.offline') : lang === 'fr' ? t('tl.code.nw.error') : result.message);
    }
  };

  const go = async () => {
    if (status) return;
    setTrouble(null);
    if (!(await ensureAiConsent())) {
      setTrouble(t('tl.code.nw.consent'));
      return;
    }
    if (language === 'python' && !pythonAgreed) {
      setDownload(true);
      return;
    }
    await write();
  };

  const written = task !== null || status?.step === 'checking';
  return (
    <View style={{ flex: 1 }}>
      {runner.host}
      <ToolPage
        title={t('tl.code.nw.title')}
        fallback="/study-tools/code-challenges"
        scrollRef={scroller}
        footer={
          task ? (
            <View>
              <Btn tone="gold" label={t('tl.code.nw.start')} onPress={() => router.replace({ pathname: '/study-tools/code-challenge', params: { id: task.id } })} />
              <Quiet label={t('tl.code.nw.another')} onPress={() => void go()} />
            </View>
          ) : (
            <Btn tone={status ? 'off' : 'gold'} label={t(status ? 'tl.code.nw.writing' : 'tl.code.nw.go')} disabled={status !== null} onPress={() => void go()} />
          )
        }
      >
        <View>
          <View style={{ zIndex: 1 }}>
            <Computer height={COMPUTER} on={status !== null || task !== null}>
              <Row gap={12} style={{ flex: 1, paddingHorizontal: 14 }}>
                <Typing busy={status !== null} />
                <View accessibilityLiveRegion="polite" style={{ flex: 1 }}>
                  {written ? (
                    <>
                      <Tick label={t('tl.code.nw.written')} index={0} />
                      {task ? <Tick label={t('tl.code.nw.solved')} index={1} /> : null}
                      {task ? <Tick label={t('tl.code.nw.passed', { n: task.tests.length })} index={2} /> : null}
                    </>
                  ) : (
                    <T size={17} lh={24} w="800" color="#ffffff" maxFontSizeMultiplier={1.15}>
                      {status ? t(status.attempt > 1 ? 'tl.code.nw.second' : 'tl.code.nw.writing') : t('tl.code.nw.hello')}
                    </T>
                  )}
                </View>
              </Row>
            </Computer>
          </View>
          {task ? <Paper key={task.id} task={task} /> : null}
        </View>

        {trouble ? (
          <Reveal style={{ marginTop: 18 }}>
            <OllieSays picture={images.oops} text={trouble} tone="no" />
          </Reveal>
        ) : null}

        {task || status ? null : (
          <SlideUp style={{ marginTop: 18 }}>
            <Head title={t('tl.code.ts.language')} style={{ marginBottom: 4 }} />
            <ChipRow items={LANGS.map((l) => ({ key: l, label: LANGUAGE_NAME[l], art: languageLogos[l] }))} value={language} onChange={onLanguage} label={t('tl.code.ts.language')} />
            <Head title={t('tl.code.nw.level')} style={{ marginTop: 14, marginBottom: 8 }} />
            <ToolSeg items={LEVELS.map((l) => ({ key: String(l), label: levelName(l, lang) }))} value={String(level)} onChange={(l) => onLevel(Number(l) as ChallengeLevel)} label={t('tl.code.nw.level')} />
            <Head title={t('tl.code.nw.topic')} style={{ marginTop: 16, marginBottom: 4 }} />
            <ChipRow items={topics.map((x) => ({ key: x.id, label: codeTopic(x.name, lang) }))} value={topic} onChange={setTopic} label={t('tl.code.nw.topic')} />
          </SlideUp>
        )}
      </ToolPage>
      {download ? (
        <PythonDownload
          onClose={() => setDownload(false)}
          onReady={() => {
            acknowledgePython();
            setDownload(false);
            void write();
          }}
          onJavascript={() => {
            setDownload(false);
            onLanguage('javascript');
          }}
        />
      ) : null}
    </View>
  );
}
