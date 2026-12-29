import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, View } from 'react-native';

import { SoftFoot, softPage } from '@/components/exam-centre/ExamParts';
import { Btn, Row, T, kp } from '@/components/kit';
import { RoundBtn } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { PaceBar, PaperMap, SitBanner, SitQuestion, TimeLeft } from '@/components/mock/SitParts';
import { clockWords } from '@/components/mock/words';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { paceOf } from '@/mock/rules';
import { serverNow, useMock, type LocalSit } from '@/mock/store';
import { syncSit } from '@/mock/sync';
import { useSitSync } from '@/mock/useSitSync';

const LAST_MINUTES = 5 * 60_000;

/** The exam paper. Every answer is kept on the phone the moment it is given, and sent when there is signal. */
export default function MockPaperScreen() {
  const { paper } = useLocalSearchParams<{ paper?: string }>();
  const sit = useMock((s) => (paper ? s.sits[paper] : undefined));
  if (!paper || !sit) return <Redirect href="/mock-seat" />;
  if (sit.status === 'finished') return <Redirect href={{ pathname: '/mock-handed', params: { paper, fresh: '1' } }} />;
  return <Paper sit={sit} />;
}

function Paper({ sit }: { sit: LocalSit }) {
  const t = useT();
  const router = useRouter();
  const p = kp();
  const { choose, toggleFlag, go, finish } = useMock.getState();
  const id = sit.paper;
  const total = sit.questions.length;
  const [now, setNow] = useState(() => serverNow());
  const [view, setView] = useState<'map' | 'ask' | null>(null);
  const [from, setFrom] = useState<1 | -1>(1);
  const net = useSitSync(id);

  const handIn = useCallback(() => {
    finish(id);
    void syncSit(id);
    haptic.success();
    router.replace({ pathname: '/mock-handed', params: { paper: id, fresh: '1' } });
  }, [finish, id, router]);

  // The clock is the exam's, not the phone's. At the end the paper hands itself in.
  useEffect(() => {
    const tick = () => {
      const at = serverNow();
      setNow(at);
      if (at >= sit.deadline) handIn();
    };
    const timer = setInterval(tick, 1000);
    const app = AppState.addEventListener('change', (s) => s === 'active' && tick());
    return () => {
      clearInterval(timer);
      app.remove();
    };
  }, [handIn, sit.deadline]);

  const left = Math.max(0, sit.deadline - now);
  const words = clockWords(left);
  const answered = sit.answers.filter((a) => a !== null).length;
  const pace = paceOf(answered, total, now - sit.openedAt, sit.deadline - sit.openedAt);
  const ahead = pace?.ahead ?? 0;
  const paceWords = !pace ? t('mock.paceStart') : ahead === 0 ? t('mock.paceOn') : ahead === 1 ? t('mock.paceAhead1') : ahead > 1 ? t('mock.paceAhead', { n: ahead }) : ahead === -1 ? t('mock.paceBehind1') : t('mock.paceBehind', { n: -ahead });

  const jump = (i: number) => {
    setFrom(i < sit.current ? -1 : 1);
    go(id, i);
    setView(null);
  };
  const last = sit.current === total - 1;

  return (
    <>
      <Screen
        tabBar={false}
        bottomPad={20}
        {...softPage()}
        header={
          <>
            <View style={{ flex: 1, marginRight: 14 }}>
              <T size={14} lh={18} w="800" color={p.sub} numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ marginBottom: 2 }}>
                {t('mock.answered', { n: answered, total })}
              </T>
              <PaceBar answered={answered} total={total} at={pace?.at ?? null} />
            </View>
            <TimeLeft words={words} late={left <= LAST_MINUTES} />
          </>
        }
        belowHeader={
          <View style={{ paddingHorizontal: 16, paddingTop: 2, paddingBottom: 8 }}>
            <SitBanner net={net} pace={paceWords} />
          </View>
        }
        footer={
          <SoftFoot>
            <Row gap={10}>
              <RoundBtn icon="arrow_back" label={t('mock.before')} onPress={() => (sit.current > 0 ? jump(sit.current - 1) : undefined)} />
              <Btn tone="lilac" icon="grid_view" label={t('mock.all', { n: total })} onPress={() => setView('map')} style={{ width: 136 }} />
              <Btn tone="violet" flex label={last ? t('mock.handIn') : t('mock.next')} trailingIcon={last ? undefined : 'arrow_forward'} onPress={() => (last ? setView('map') : jump(sit.current + 1))} />
            </Row>
          </SoftFoot>
        }
      >
        <View style={{ paddingHorizontal: 16, paddingTop: 6 }}>
          <SitQuestion key={sit.current} question={sit.questions[sit.current]} n={sit.current + 1} total={total} choice={sit.answers[sit.current]} flagged={sit.flags[sit.current]} from={from} onChoose={(i) => choose(id, sit.current, i)} onFlag={() => toggleFlag(id, sit.current)} />
        </View>
      </Screen>
      <PaperMap sit={sit} view={view} left={words} onJump={jump} onAsk={() => setView('ask')} onClose={() => setView(null)} onHandIn={handIn} />
    </>
  );
}
