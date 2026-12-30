import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { useRun, type Run } from '@/components/invite/run';
import { SoftFoot, softPage } from '@/components/exam-centre/ExamParts';
import { Btn, Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn, SoftCard, TopRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { ClimbHero, CLIMB_MS } from '@/components/mock/ClimbHero';
import { useToCentre } from '@/components/mock/MockGate';
import { ResultGate } from '@/components/mock/ResultGate';
import { EASE, kf } from '@/components/moments/kit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { PopIn, Rise } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { useMe } from '@/mock/me';
import { subjectName } from '@/mock/rules';
import type { MockResult } from '@/mock/types';
import { useSettingsStore } from '@/store/settings';
import { isDark } from '@/theme';

/** One paper's result: the climb to the rank, then topic by topic. */
export default function MockResultScreen() {
  return <ResultGate>{(result) => <Result key={result.paper} result={result} />}</ResultGate>;
}

function Result({ result }: { result: MockResult }) {
  const t = useT();
  const router = useRouter();
  const toCentre = useToCentre();
  const p = kp();
  const me = useMe();
  const { width } = useWindowDimensions();
  const language = useSettingsStore((s) => s.language);
  const [round, setRound] = useState(0);
  const ranked = result.rank !== null && result.betterThan !== null;
  const bars = useRun(900, { auto: true, delay: ranked ? 900 : 300 });
  const wrong = result.wrong.length;
  const to = (pathname: '/mock-plan' | '/mock-everyone' | '/mock-share') => router.push({ pathname, params: { paper: result.paper } });
  const subject = subjectName(result, language);
  const last = result.betterThan === 0;
  const why = !result.enough && result.inTime ? { title: t('mock.tooFew'), body: t('mock.tooFewBody', { n: result.students, subject }) } : result.late ? { title: t('mock.lateNoRank'), body: t('mock.lateNoRankBody') } : { title: t('mock.arrivedLate'), body: t('mock.arrivedLateBody') };
  const mint = { bg: isDark() ? p.mintBg : '#dcf7e6', ink: isDark() ? p.mintInk : '#0a5c2a' };

  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      {...softPage()}
      footer={
        <SoftFoot style={{ gap: 8 }}>
          {wrong > 0 ? <Btn tone="gold" label={wrong === 1 ? t('mock.toPlan1') : t('mock.toPlan', { n: wrong })} onPress={() => to('/mock-plan')} /> : <Btn tone="gold" icon="share" label={t('mock.share')} onPress={() => to('/mock-share')} />}
          {result.everyone || ranked ? (
            <Row gap={10}>
              {result.everyone ? <Btn sm flex tone="lilac" label={t('mock.everyoneShort')} onPress={() => to('/mock-everyone')} /> : null}
              {ranked ? <Btn sm flex tone="lilac" label={t('mock.climbAgain')} onPress={() => setRound((n) => n + 1)} /> : null}
            </Row>
          ) : null}
        </SoftFoot>
      }
    >
      <TopRow>
        <RoundBtn icon="close" label={t('mock.toCentre')} onPress={toCentre} />
        <T size={20} lh={26} w="900" center accessibilityRole="header" style={{ flex: 1 }}>
          {subject}
        </T>
        <RoundBtn icon="share" label={t('mock.share')} onPress={() => to('/mock-share')} />
      </TopRow>
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        {ranked ? (
          <ClimbHero key={round} width={width - 32} rank={result.rank!} students={result.students} betterThan={result.betterThan!} score={result.score} max={result.max} avatar={me.avatar} />
        ) : (
          <ScoreHero score={result.score} max={result.max} title={why.title} body={why.body} />
        )}
        {ranked ? (
          <Rise delay={CLIMB_MS * 0.3}>
            <Row gap={10} style={{ paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, backgroundColor: mint.bg }}>
              <View style={{ flex: 1 }}>
                <T size={17} lh={23} w="900" color={mint.ink}>
                  {last ? t('mock.lastBody') : t('mock.betterThan', { n: result.betterThan! })}
                </T>
                <Row gap={6}>
                  <Ms name="lock" size={16} color={mint.ink} />
                  <T size={14} lh={19} w="700" color={mint.ink} style={{ flexShrink: 1 }}>
                    {t('mock.onlyYouRank')}
                  </T>
                </Row>
              </View>
              {result.betterThan! >= 50 ? <ArtIcon name="ui-crown" size={44} /> : null}
            </Row>
          </Rise>
        ) : null}
        {wrong === 0 ? (
          <T size={16} lh={22} w="900" center color={mint.ink}>
            {t('mock.fullMarks')}
          </T>
        ) : null}
        <SoftCard style={{ paddingVertical: 8, paddingHorizontal: 14 }}>
          {result.topics.map((x, i) => (
            <TopicBar key={x.topic} i={Math.min(i, 5)} run={bars} topic={x.topic} right={x.right} total={x.total} />
          ))}
        </SoftCard>
      </View>
    </Screen>
  );
}

/** Without a rank: the score, and plainly why there is no rank. */
function ScoreHero({ score, max, title, body }: { score: number; max: number; title: string; body: string }) {
  const t = useT();
  return (
    <View style={{ borderRadius: 26, backgroundColor: '#4a2bd1', marginBottom: 5, boxShadow: '0 5px 0 0 #2f1a99', paddingVertical: 24, paddingHorizontal: 18, alignItems: 'center', gap: 6 }}>
      <T size={15} lh={20} w="800" color="#ffffff">
        {t('mock.yourScore')}
      </T>
      <PopIn>
        <View accessible accessibilityLabel={t('mock.scoreOnly', { score, max })} style={{ paddingHorizontal: 22, paddingVertical: 4, borderRadius: 18, backgroundColor: '#ffffff' }}>
          <T size={46} lh={56} w="900" color="#c2183f" maxFontSizeMultiplier={1}>
            {score}/{max}
          </T>
        </View>
      </PopIn>
      <T size={20} lh={26} w="900" color="#ffffff" center style={{ marginTop: 8 }}>
        {title}
      </T>
      <T size={15} lh={21} w="700" color="#ffffff" center>
        {body}
      </T>
    </View>
  );
}

function TopicBar({ i, run, topic, right, total }: { i: number; run: Run; topic: string; right: number; total: number }) {
  const t = useT();
  const share = right / total;
  const at = i * 9;
  const grow = useAnimatedStyle(() => ({ width: `${Math.max(0, kf(run.t.value, 900, [[at, 0], [at + 50, share * 100]], EASE.soft))}%` }));
  return (
    <View accessible accessibilityLabel={`${topic}: ${t('mock.nOf', { n: right, total })}`} style={{ minHeight: 34, paddingVertical: 5, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <T size={15} lh={19} w="800" numberOfLines={2} style={{ width: '38%' }}>
        {topic}
      </T>
      <View style={{ flex: 1, height: 12, borderRadius: 6, backgroundColor: soft().track, overflow: 'hidden' }}>
        <Animated.View style={[{ height: 12, borderRadius: 6, backgroundColor: share >= 0.75 ? '#22c55e' : '#FFC93C' }, grow]} />
      </View>
      <T size={15} lh={19} w="900" style={{ minWidth: 58, textAlign: 'right' }}>
        {t('mock.nOf', { n: right, total })}
      </T>
    </View>
  );
}
