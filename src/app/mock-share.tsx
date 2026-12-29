import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { View, useWindowDimensions, type HostInstance } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { useRun } from '@/components/invite/run';
import { SoftFoot, softPage } from '@/components/exam-centre/ExamParts';
import { Btn, Row, T, Toggle, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard, TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { CERT, CERT_MS, Certificate } from '@/components/mock/Certificate';
import { ResultGate } from '@/components/mock/ResultGate';
import { placeSuffix } from '@/components/mock/words';
import { EASE, kf } from '@/components/moments/kit';
import { useT } from '@/i18n';
import { longDate } from '@/lib/plain-date';
import { canShareCards, sharePicture } from '@/lib/share-card';
import { useMe } from '@/mock/me';
import { subjectName } from '@/mock/rules';
import type { MockResult } from '@/mock/types';
import { useSettingsStore } from '@/store/settings';

const TURN_MS = 520;

/** The certificate. The score and the rank stay off it until the student switches them on. */
export default function MockShareScreen() {
  return <ResultGate>{(result) => <Share key={result.paper} result={result} />}</ResultGate>;
}

function Share({ result }: { result: MockResult }) {
  const t = useT();
  const router = useRouter();
  const me = useMe();
  const { width } = useWindowDimensions();
  const language = useSettingsStore((s) => s.language);
  const [score, setScore] = useState(false);
  const [rank, setRank] = useState(false);
  const [busy, setBusy] = useState(false);
  const shot = useRef<HostInstance>(null);
  const run = useRun(CERT_MS, { auto: true });
  const turn = useRun(TURN_MS);
  const scale = Math.min(1, (width - 32) / CERT.w);
  const back = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/mock-result', params: { paper: result.paper } }));

  // It comes in turning once; a switch gives it a quick wobble as the words change. At rest it has no turn at all, so it stays sharp.
  const card = useAnimatedStyle(() => {
    const a = kf(run.t.value, CERT_MS, [[0, -90], [18, 12], [26, 0]], EASE.out);
    const b = kf(turn.t.value, TURN_MS, [[0, 0], [35, 24], [70, -10], [100, 0]], EASE.inOut);
    const deg = a + b;
    return { transform: Math.abs(deg) < 0.05 ? [] : [{ perspective: 1100 }, { rotateY: `${deg}deg` }] };
  });

  const theScore = `${result.score}/${result.max}`;
  const theRank = result.rank === null ? '' : t('mock.certRankSub', { rank: `${result.rank}${placeSuffix(result.rank, language)}`, n: result.students });
  const chips = [...(score ? [{ key: 'score', label: theScore, bg: '#ffe4e9', ink: '#8f0f2d' }] : []), ...(rank && theRank ? [{ key: 'rank', label: theRank, bg: '#fff1c9', ink: '#5c4300' }] : [])];
  const line = result.enough && result.inTime ? t('mock.certLine', { n: result.students }) : t('mock.certLineAlone');
  const share = async () => {
    if (busy) return;
    setBusy(true);
    await sharePicture(shot, CERT, t('mock.share')).catch(() => undefined);
    setBusy(false);
  };

  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      {...softPage()}
      footer={
        <SoftFoot style={{ gap: 8 }}>
          {canShareCards ? <Btn tone="gold" icon="share" label={t('invite.sharePicture')} disabled={busy} onPress={() => void share()} /> : null}
          <Btn sm tone="lilac" label={t('invite.title')} onPress={() => router.push('/invite')} />
        </SoftFoot>
      }
    >
      <TitleRow title={t('mock.share')} onBack={back} label={t('community.back')} />
      <View style={{ paddingHorizontal: 16, gap: 18 }}>
        <View style={{ height: CERT.h * scale + 6, alignItems: 'center' }}>
          <View style={{ width: CERT.w * scale, height: CERT.h * scale }}>
            <View style={{ width: CERT.w, height: CERT.h, transformOrigin: 'left top', transform: scale === 1 ? [] : [{ scale }] }}>
              <Animated.View style={[{ borderRadius: 20, boxShadow: `0 6px 0 0 ${soft().bigLip}` }, card]}>
                <Certificate shot={shot} run={run} name={me.name || t('mock.aStudent')} detail={`${subjectName(result, language)}, ${longDate(result.day, language)}`} line={line} chips={chips} />
              </Animated.View>
            </View>
          </View>
        </View>
        <SoftCard style={{ paddingVertical: 4, paddingHorizontal: 14 }}>
          <Switch
            title={t('mock.certScore')}
            sub={score ? t('mock.certScoreSub', { score: result.score, max: result.max }) : t('mock.certHidden')}
            on={score}
            onChange={(on) => {
              setScore(on);
              turn.play();
            }}
          />
          {theRank ? (
            <Switch
              border
              title={t('mock.certRank')}
              sub={rank ? theRank : t('mock.certHidden')}
              on={rank}
              onChange={(on) => {
                setRank(on);
                turn.play();
              }}
            />
          ) : null}
        </SoftCard>
      </View>
    </Screen>
  );
}

function Switch({ title, sub, on, onChange, border }: { title: string; sub: string; on: boolean; onChange: (on: boolean) => void; border?: boolean }) {
  return (
    <Row gap={12} style={{ minHeight: 60, paddingVertical: 6, borderTopWidth: border ? 1 : 0, borderTopColor: soft().line }}>
      <View style={{ flex: 1 }}>
        <T size={16} lh={21} w="900">
          {title}
        </T>
        <T size={14} lh={18} w="600" color={kp().sub}>
          {sub}
        </T>
      </View>
      <Toggle on={on} onChange={onChange} label={title} />
    </Row>
  );
}
