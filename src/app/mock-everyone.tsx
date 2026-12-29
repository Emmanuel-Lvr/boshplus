import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { Choices, softPage } from '@/components/exam-centre/ExamParts';
import { Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard, TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { MarksChart } from '@/components/mock/MarksChart';
import { MockEmpty } from '@/components/mock/MockGate';
import { ResultGate } from '@/components/mock/ResultGate';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { Rise, SwapIn } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { bandOf, myBand } from '@/mock/after-plan';
import { useMe } from '@/mock/me';
import { subjectName } from '@/mock/rules';
import { useMock } from '@/mock/store';
import type { MockEveryone, MockResult } from '@/mock/types';
import { useSettingsStore } from '@/store/settings';
import { isDark } from '@/theme';

/** How everyone did: marks of all the students of one paper, and the top ten. Nobody can be picked out of it. */
export default function MockEveryoneScreen() {
  return <ResultGate>{(result) => <Everyone key={result.paper} first={result} />}</ResultGate>;
}

const TOP = 'top';

function Everyone({ first }: { first: MockResult }) {
  const t = useT();
  const router = useRouter();
  const results = useMock((s) => s.results);
  const opened = useMock((s) => s.rewarded);
  const language = useSettingsStore((s) => s.language);
  // Only papers whose envelope is open: another score is never given away here.
  const mine = Object.values(results).filter((r) => r.everyone && r.event === first.event && (r.paper === first.paper || opened.includes(r.paper)));
  const [paper, setPaper] = useState(first.paper);
  const [top, setTop] = useState(false);
  const result = mine.find((r) => r.paper === paper) ?? first;
  const back = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/mock-result', params: { paper: first.paper } }));
  if (!result.everyone) return <MockEmpty outcome="unavailable" onRetry={back} title={t('mock.tooFew')} body={t('mock.tooFewBody', { n: result.students, subject: subjectName(result, language) })} />;
  return (
    <Screen tabBar={false} bottomPad={32} {...softPage()}>
      <TitleRow title={t('mock.everyone')} onBack={back} label={t('community.back')} />
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        <Choices
          label={t('mock.everyone')}
          items={[...mine.map((r) => ({ key: r.paper, label: mine.length > 1 ? subjectName(r, language) : t('mock.marks') })), { key: TOP, label: t('mock.topTen') }]}
          value={top ? TOP : result.paper}
          onChange={(k) => {
            setTop(k === TOP);
            if (k !== TOP) setPaper(k);
          }}
          height={46}
          size={15}
        />
        {top ? <TopTen everyone={result.everyone} max={result.max} /> : <Marks key={result.paper} result={result} everyone={result.everyone} />}
      </View>
    </Screen>
  );
}

function Marks({ result, everyone }: { result: MockResult; everyone: MockEveryone }) {
  const t = useT();
  const p = kp();
  const me = useMe();
  const { width } = useWindowDimensions();
  // A paper sat late or received late is not among these students.
  const mine = result.rank === null ? null : myBand(result.score, result.max);
  const [picked, setPicked] = useState(mine ?? everyone.spread.indexOf(Math.max(...everyone.spread)));
  const [a, b] = bandOf(picked, result.max);
  const others = everyone.spread[picked] - 1;
  const say = picked !== mine ? t('mock.bandLine', { n: everyone.spread[picked], total: result.students, a, b }) : others > 0 ? t('mock.hereWith', { score: result.score, n: others }) : t('mock.hereAlone', { score: result.score });
  const right = Math.round((100 * everyone.hardest.right) / Math.max(1, result.students));
  const ofSix = Math.round((right / 100) * 6);
  return (
    <>
      <SoftCard style={{ paddingVertical: 12, paddingHorizontal: 8, flexDirection: 'row' }}>
        <Stat n={result.students} label={t('mock.students')} />
        <Stat n={everyone.average} label={t('mock.average')} />
        <Stat n={everyone.best} label={t('mock.bestOf', { n: result.max })} />
      </SoftCard>
      <MarksChart spread={everyone.spread} max={result.max} mine={mine} picked={picked} onPick={setPicked} avatar={me.avatar} width={width - 32} />
      <View accessibilityLiveRegion="polite" style={{ minHeight: 62, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, backgroundColor: isDark() ? soft().track : '#e9e3ff', justifyContent: 'center' }}>
        <SwapIn key={picked}>
          <T size={16} lh={22} w="800" color={isDark() ? soft().ink : '#2f1a99'}>
            {say}
          </T>
        </SwapIn>
      </View>
      <SoftCard style={{ paddingVertical: 11, paddingHorizontal: 14 }}>
        <Row gap={12}>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {Array.from({ length: 6 }, (_, i) => (
              <View key={i} style={{ width: 9, height: 30, borderRadius: 5, backgroundColor: i < ofSix ? '#22c55e' : '#ffb3c1' }} />
            ))}
          </View>
          <View style={{ flex: 1 }}>
            <T size={16} lh={21} w="900">
              {t('mock.hardest', { n: everyone.hardest.idx + 1 })}
            </T>
            <T size={14} lh={19} w="700" color={p.sub}>
              {t('mock.hardestSub', { topic: everyone.hardest.topic, n: right })}
            </T>
          </View>
        </Row>
      </SoftCard>
    </>
  );
}

const Stat = ({ n, label }: { n: number; label: string }) => (
  <View accessible style={{ flex: 1, alignItems: 'center' }}>
    <T size={25} lh={31} w="900">
      {n}
    </T>
    <T size={14} lh={19} w="700" center color={kp().sub}>
      {label}
    </T>
  </View>
);

/** The ten best scores. Students with the same score share a place. */
function TopTen({ everyone, max }: { everyone: MockEveryone; max: number }) {
  const t = useT();
  const p = kp();
  const me = useMe();
  const s = soft();
  return (
    <>
      <SoftCard style={{ paddingVertical: 4, paddingHorizontal: 14 }}>
        {everyone.top.map((x, i) => {
          const place = everyone.top.findIndex((y) => y.score === x.score) + 1;
          const name = x.mine ? me.name || x.name || t('mock.aStudent') : (x.name ?? t('mock.aStudent'));
          return (
            <Rise key={i} delay={(everyone.top.length - 1 - i) * 70}>
              <View accessible accessibilityLabel={`${place}. ${name}, ${t('mock.scoreOnly', { score: x.score, max })}`} style={{ minHeight: 46, paddingVertical: 5, borderTopWidth: i ? 1 : 0, borderTopColor: s.line, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: place === 1 ? '#FFC93C' : s.track }}>
                  <T size={15} lh={20} w="900" color={place === 1 ? '#4a3700' : s.ink} maxFontSizeMultiplier={1}>
                    {place}
                  </T>
                </View>
                {x.mine || x.name ? (
                  <StudentAvatar id={x.mine ? me.avatar : x.avatar} size={34} />
                ) : (
                  <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: s.track, alignItems: 'center', justifyContent: 'center' }}>
                    <Ms name="person" size={21} color={s.ink} fill />
                  </View>
                )}
                <T size={16} lh={21} w={x.mine || x.name ? '900' : '700'} color={x.mine ? s.ink : p.text} numberOfLines={1} style={{ flex: 1 }}>
                  {name}
                </T>
                <T size={16} lh={21} w="900">
                  {x.score}
                </T>
              </View>
            </Rise>
          );
        })}
      </SoftCard>
      <T size={14} lh={20} w="700" color={p.sub} style={{ paddingHorizontal: 4 }}>
        {t('mock.nameRule')}
      </T>
    </>
  );
}
