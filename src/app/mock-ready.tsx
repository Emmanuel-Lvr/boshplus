import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { SoftFoot, softPage } from '@/components/exam-centre/ExamParts';
import { Btn, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard, TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { TickDot } from '@/components/mock/MockArt';
import { MockEmpty } from '@/components/mock/MockGate';
import { ReadyDial, ReadyPath } from '@/components/mock/ReadyParts';
import { PopIn, Rise, SwapIn } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { useMe } from '@/mock/me';
import type { ReadyDay } from '@/mock/ready-plan';
import { hour, subjectName } from '@/mock/rules';
import type { MockDay } from '@/mock/types';
import { useMockDay } from '@/mock/useMockDay';
import { useReady } from '@/mock/useReady';
import { useSettingsStore } from '@/store/settings';
import { isDark } from '@/theme';

/** "Get ready": how ready the student is, and one small thing a day until Mock Exam Day. */
export default function MockReadyScreen() {
  const { day, now, outcome, refresh } = useMockDay(60_000);
  return day ? <Ready day={day} now={now} /> : <MockEmpty outcome={outcome} onRetry={() => void refresh()} />;
}

function Ready({ day, now }: { day: MockDay; now: number }) {
  const t = useT();
  const router = useRouter();
  const p = kp();
  const me = useMe();
  const language = useSettingsStore((s) => s.language);
  const { percent, lift, weakest, task, days, total } = useReady(day, now);
  const ahead = days.findIndex((d) => d.state === 'next');
  const at = ahead === -1 ? days.length - 1 : Math.max(0, ahead - 1);
  const [picked, setPicked] = useState<number | null>(null);
  const sel = Math.min(picked ?? at, days.length - 1);
  const shown = days[sel];
  const today = days[at];
  const name = (d: ReadyDay) => {
    const x = task(d).paper;
    return x ? subjectName(x, language) : '';
  };
  const words = (d: ReadyDay): [string, string] => {
    const x = task(d);
    const subject = name(d);
    switch (d.task) {
      case 'warm':
        return [t('mock.taskWarm'), t('mock.taskWarmSub', { subject })];
      case 'lesson':
        return [x.title ?? t('mock.taskLesson'), subject || t('mock.taskLessonSub')];
      case 'fix':
        return [t('mock.taskFix'), t('mock.taskFixSub')];
      case 'practice':
        return [x.title ?? t('mock.taskPractice', { subject }), x.title ? t('mock.taskWarmSub', { subject }) : t('mock.taskPracticeSub')];
      case 'paper':
        return [t('mock.taskHalf'), t('mock.taskHalfSub', { subject })];
      case 'rest':
        return [t('mock.taskRest'), t('mock.taskRestSub')];
      case 'check':
        return [t('mock.taskCheck'), t('mock.taskCheckSub')];
      default:
        return [t('mock.title'), x.paper ? t('mock.taskDay', { time: hour(x.paper.startsAt), subject }) : ''];
    }
  };
  const [title, sub] = words(shown);
  const go = today ? task(today).href : null;
  const eyebrow = shown.task === 'exam' ? t('mock.bigDay') : sel === at && shown.state !== 'next' ? t('mock.todayOf', { n: shown.n, total }) : t('mock.dayOf', { n: shown.n, total });
  const subject = weakest ? subjectName(weakest, language) : '';
  const back = () => (router.canGoBack() ? router.back() : router.replace('/mock-seat'));

  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      {...softPage()}
      footer={
        today?.state === 'done' ? (
          <SoftFoot>
            <PopIn>
              <Row gap={10} center style={{ minHeight: 56, borderRadius: 16, paddingHorizontal: 12, backgroundColor: isDark() ? p.mintBg : '#dcf7e6' }}>
                <TickDot size={26} />
                <T size={16} lh={21} w="900" color={isDark() ? p.mintInk : '#0a5c2a'} style={{ flexShrink: 1 }}>
                  {t('mock.doneToday')}
                </T>
              </Row>
            </PopIn>
          </SoftFoot>
        ) : go ? (
          <SoftFoot>
            <Btn tone="gold" label={t('mock.doToday')} trailingIcon="arrow_forward" onPress={() => router.push(go)} />
          </SoftFoot>
        ) : undefined
      }
    >
      <TitleRow title={t('mock.readyToday')} onBack={back} label={t('community.back')} />
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        <Rise>
          <ReadyDial percent={percent} note={percent === null ? t('mock.readyNone', { subject }) : t('mock.readyLift', { subject: lift ?? subject })} />
        </Rise>
        <ReadyPath
          days={days}
          sel={sel}
          onSelect={setPicked}
          avatar={me.avatar}
          subjectOf={(d) => {
            const x = task(d).paper;
            return x ? { id: x.subjectId, name: x.subject } : null;
          }}
        />
        <SoftCard style={{ paddingVertical: 12, paddingHorizontal: 14, minHeight: 76, justifyContent: 'center' }}>
          <SwapIn key={shown.date}>
            <T size={14} lh={19} w="800" color={soft().ink}>
              {eyebrow}
            </T>
            <T size={18} lh={24} w="900">
              {title}
            </T>
            {sub ? (
              <T size={14} lh={19} w="600" color={p.sub}>
                {sub}
              </T>
            ) : null}
          </SwapIn>
        </SoftCard>
      </View>
    </Screen>
  );
}
