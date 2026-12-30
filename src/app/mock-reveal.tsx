import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useRun } from '@/components/invite/run';
import { SoftFoot } from '@/components/exam-centre/ExamParts';
import { Btn, Ms, Row, T } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { useToCentre } from '@/components/mock/MockGate';
import { ResultGate } from '@/components/mock/ResultGate';
import { REVEAL_MS, RevealScene, WRITTEN } from '@/components/mock/RevealScene';
import { useAfter, useMayPlay } from '@/components/moments/kit';
import { PopIn, SwapIn } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { useMe } from '@/mock/me';
import { NOT_OURS, rewardMock } from '@/mock/reward';
import { mockXp, subjectName } from '@/mock/rules';
import { useMock } from '@/mock/store';
import type { MockResult } from '@/mock/types';
import { useSettingsStore } from '@/store/settings';

/** The envelope: the student breaks the seal, and only then is the score shown. */
export default function MockRevealScreen() {
  return <ResultGate>{(result) => <Reveal key={result.paper} result={result} />}</ResultGate>;
}

function Reveal({ result }: { result: MockResult }) {
  const t = useT();
  const router = useRouter();
  const toCentre = useToCentre();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const me = useMe();
  const mayPlay = useMayPlay();
  const language = useSettingsStore((s) => s.language);
  const seat = useMock((s) => (s.day?.id === result.event ? s.day.seat?.seat : undefined));
  const claim = useMock((s) => s.claims[result.paper]);
  const [first] = useState(() => !useMock.getState().rewarded.includes(result.paper));
  const [broken, setBroken] = useState(false);
  const [written, setWritten] = useState(false);
  const [stage, setStage] = useState(0);
  const run = useRun(REVEAL_MS, { rest: 'start' });
  const subject = subjectName(result, language);

  const open = () => {
    if (broken) return;
    setBroken(true);
    haptic.warning();
    playSound('start');
    run.play();
    rewardMock(result, `${t('mock.title')}: ${subject}`);
  };
  useAfter(broken && !written, mayPlay ? WRITTEN : 0, () => {
    setWritten(true);
    haptic.success();
    playSound('bonus');
  });
  const seal = () => {
    run.t.set(0);
    setBroken(false);
    setWritten(false);
  };

  const well = result.max > 0 && result.score / result.max >= 0.5;
  const xp = first && claim !== NOT_OURS ? mockXp(result.score) : 0;
  const head = !written ? t('mock.cardResults') : well ? (me.name ? t('mock.great', { name: me.name }) : t('mock.greatNoName')) : me.name ? t('mock.well', { name: me.name }) : t('mock.wellNoName');
  const sub = !written ? t('mock.onlyYou') : xp > 0 ? t('mock.scoreXp', { score: result.score, max: result.max, xp }) : t('mock.scoreOnly', { score: result.score, max: result.max });
  const ranked = result.rank !== null;

  return (
    <View style={{ flex: 1, backgroundColor: soft().page }}>
      <StatusBar style="light" />
      <View style={{ flex: 1, paddingTop: insets.top + 8, backgroundColor: '#4a2bd1', borderBottomLeftRadius: 40, borderBottomRightRadius: 40, overflow: 'hidden' }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('mock.close')} onPress={toCentre} style={{ marginLeft: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' }}>
          <Ms name="close" size={24} color="#ffffff" />
        </Pressable>
        <View accessibilityLiveRegion="polite" style={{ paddingHorizontal: 24, minHeight: 88 }}>
          <SwapIn key={written ? 'after' : 'before'}>
            <T size={25} lh={31} w="900" color="#ffffff" center accessibilityRole="header">
              {head}
            </T>
            <T size={16} lh={22} w="700" color="#ffffff" center style={{ marginTop: 3 }}>
              {sub}
            </T>
          </SwapIn>
        </View>
        <View onLayout={(e) => setStage(e.nativeEvent.layout.height)} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 18 }}>
          {stage > 0 ? <RevealScene run={run} broken={broken} onBreak={open} subject={subject} who={me.name && seat ? t('mock.nameSeat', { name: me.name, n: seat }) : me.name} score={result.score} max={result.max} scale={Math.min(1.15, (stage - 22) / 404, (width - 40) / 300)} /> : null}
        </View>
      </View>
      <SoftFoot style={{ gap: 8, borderTopWidth: 0, paddingBottom: Math.max(16, insets.bottom + 6) }}>
        {written ? (
          <PopIn>
            <Btn tone="gold" label={ranked ? t('mock.seeRank') : t('mock.seeTopics')} trailingIcon="arrow_forward" onPress={() => router.replace({ pathname: '/mock-result', params: { paper: result.paper } })} />
          </PopIn>
        ) : (
          <Btn tone="gold" label={t('mock.breakSeal')} disabled={broken} onPress={open} />
        )}
        <Row gap={10}>
          {written ? <Btn sm flex tone="lilac" label={t('mock.sealAgain')} onPress={seal} /> : <Btn sm flex tone="lilac" label={t('mock.later')} disabled={broken} onPress={toCentre} />}
        </Row>
      </SoftFoot>
    </View>
  );
}
