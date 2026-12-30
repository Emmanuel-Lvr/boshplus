import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useRun, type Run } from '@/components/invite/run';
import { SoftFoot, softPage } from '@/components/exam-centre/ExamParts';
import { Btn, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard, TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { LockBody, LockBow, Quiet, TickDot } from '@/components/mock/MockArt';
import { MockEmpty } from '@/components/mock/MockGate';
import { EASE, kf } from '@/components/moments/kit';
import { PopIn, Pulse } from '@/components/ui/motion';
import { useT, type StringKey } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { checkPhone, problemsOf, type PhoneCheck } from '@/mock/phone-check';
import { syncMockReminders } from '@/mock/reminders';
import { dateOf } from '@/mock/rules';
import { serverNow, useMock } from '@/mock/store';
import type { MockDay } from '@/mock/types';
import { useMockDay } from '@/mock/useMockDay';
import { ensureReminderPermission } from '@/reminders';
import { isDark } from '@/theme';

/** Each line is ticked in turn, this far apart. */
const STEP = 620;
const LINES = 5;

/** "Check my phone": every line is really looked at, and what can be put right here has its button. */
export default function MockCheckScreen() {
  const { day, outcome, refresh } = useMockDay();
  return day ? <Check day={day} /> : <MockEmpty outcome={outcome} onRetry={() => void refresh()} />;
}

function Check({ day }: { day: MockDay }) {
  const t = useT();
  const router = useRouter();
  const p = kp();
  const [found, setFound] = useState<PhoneCheck | null>(null);
  const [shown, setShown] = useState(0);
  const [round, setRound] = useState(0);
  const beam = useRun(LINES * STEP + 900, { auto: true });
  const lock = useRun(700);
  const shield = useRun(900, { rest: 'start' });
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    let live = true;
    const clear = () => timers.current.splice(0).forEach(clearTimeout);
    void checkPhone().then((c) => {
      if (!live) return;
      setFound(c);
      if (c.papers) lock.play();
      timers.current = Array.from({ length: LINES }, (_, i) =>
        setTimeout(() => {
          setShown(i + 1);
          haptic.select();
          if (i === LINES - 1) {
            useMock.getState().markChecked(day.id, dateOf(serverNow()));
            if (problemsOf(c) === 0) {
              haptic.success();
              shield.play();
            }
          }
        }, (i + 1) * STEP),
      );
    });
    return () => {
      live = false;
      clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a round of checks is started by `round`, never by a drawing.
  }, [round, day.id]);

  const again = () => {
    setFound(null);
    setShown(0);
    setRound((n) => n + 1);
    beam.play();
  };
  const turnOn = useCallback(
    () =>
      void ensureReminderPermission()
        .then(() => syncMockReminders())
        .then((reminders) => {
          setFound((c) => (c ? { ...c, reminders } : c));
          if (reminders === 'on') shield.play();
        }),
    [shield],
  );

  const all = !!found && shown === LINES;
  const wrong = found ? problemsOf(found) : 0;
  // No signal is fine today: it shows a quiet mark, never a problem.
  const lines: { title: StringKey; sub: string; ok: boolean; quiet?: boolean }[] = [
    { title: 'mock.ckPapers', sub: found && !found.papers ? t('mock.ckPapersNo') : t('mock.ckPapersOk'), ok: found?.papers ?? true },
    { title: 'mock.ckRoom', sub: found && !found.room ? t('mock.ckRoomNo') : t('mock.ckRoomOk'), ok: found?.room ?? true },
    { title: 'mock.ckClock', sub: found && found.clockOff ? t('mock.ckClockNo', { n: found.clockOff }) : t('mock.ckClockOk'), ok: true },
    { title: 'mock.ckRemind', sub: found?.reminders === 'off' ? t('mock.ckRemindNo') : found?.reminders === 'unsupported' ? t('mock.ckRemindNone') : t('mock.ckRemindOk'), ok: found ? found.reminders === 'on' : true },
    { title: 'mock.ckSignal', sub: found && !found.signal ? t('mock.ckSignalNo') : t('mock.ckSignalOk'), ok: found?.signal ?? true, quiet: true },
  ];
  const status = !all ? { bg: soft().track, ink: p.sub, label: t('mock.phoneChecking') } : wrong === 0 ? { bg: isDark() ? p.mintBg : '#dcf7e6', ink: isDark() ? p.mintInk : '#0a5c2a', label: t('mock.phoneReady') } : { bg: isDark() ? p.goldBg : '#fff1c9', ink: isDark() ? p.goldInk : '#5c4300', label: wrong === 1 ? t('mock.phoneAlmost1') : t('mock.phoneAlmost', { n: wrong }) };

  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      {...softPage()}
      footer={
        <SoftFoot style={{ gap: 8 }}>
          <View accessibilityLiveRegion="polite" style={{ minHeight: 54, borderRadius: 16, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: status.bg }}>
            <T size={17} lh={22} w="900" color={status.ink} center>
              {status.label}
            </T>
          </View>
          <Row gap={10}>
            <Btn sm flex tone="lilac" label={t('mock.checkAgain')} disabled={!all} onPress={again} />
            <Btn sm flex tone="lilac" label={t('mock.backSeat')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/mock-seat'))} />
          </Row>
        </SoftFoot>
      }
    >
      <TitleRow title={t('mock.checkPhone')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/mock-seat'))} label={t('community.back')} />
      <View style={{ paddingHorizontal: 16, gap: 16 }}>
        <PhoneArt beam={beam} lock={lock} shield={shield} part={shown / LINES} locked={!!found?.papers} safe={all && wrong === 0} />
        <SoftCard style={{ paddingVertical: 4, paddingHorizontal: 14 }}>
          {lines.map((x, i) => {
            const on = i < shown;
            return (
              <Row key={x.title} gap={12} style={{ minHeight: 58, paddingVertical: 7, borderTopWidth: i ? 1 : 0, borderTopColor: soft().line }}>
                <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: soft().track }}>
                  {on ? (
                    <PopIn>
                      {x.ok ? (
                        <TickDot size={32} />
                      ) : (
                        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: x.quiet ? '#7c4dff' : '#FFC93C', alignItems: 'center', justifyContent: 'center' }}>
                          <T size={19} lh={24} w="900" color={x.quiet ? '#ffffff' : '#4a3700'} maxFontSizeMultiplier={1}>
                            {x.quiet ? 'i' : '!'}
                          </T>
                        </View>
                      )}
                    </PopIn>
                  ) : null}
                </View>
                <View style={{ flex: 1, minWidth: 0, opacity: on ? 1 : 0.55 }}>
                  <T size={16} lh={21} w="900">
                    {t(x.title)}
                  </T>
                  <T size={14} lh={19} w="600" color={p.sub}>
                    {on ? x.sub : ' '}
                  </T>
                </View>
                {on && i === 3 && found?.reminders === 'off' ? <Btn sm tone="gold" label={t('mock.turnOn')} onPress={turnOn} /> : null}
                {on && i === 0 && found && !found.papers && all ? <Btn sm tone="gold" label={t('mock.save')} onPress={again} /> : null}
              </Row>
            );
          })}
        </SoftCard>
      </View>
    </Screen>
  );
}

const Lines = ({ widths }: { widths: number[] }) => (
  <>
    {widths.map((w, i) => (
      <View key={i} style={{ position: 'absolute', left: 8, top: 12 + i * 13, width: w, height: 5, borderRadius: 3, backgroundColor: '#cfc6f5' }} />
    ))}
  </>
);

/** A phone with two papers in it: a beam runs down it, the padlock shuts, and a shield lands when all is well. */
function PhoneArt({ beam, lock, shield, part, locked, safe }: { beam: Run; lock: Run; shield: Run; part: number; locked: boolean; safe: boolean }) {
  const scan = useAnimatedStyle(() => {
    const v = beam.t.value;
    const end = v >= beam.length - 1;
    return { opacity: end ? 0 : 1, transform: [{ translateY: -60 + ((v % 850) / 850) * 270 }] };
  });
  const drop = useAnimatedStyle(() => ({ transform: [{ translateY: kf(lock.t.value, 700, [[0, 40], [60, 0]], EASE.back) }, { scale: kf(lock.t.value, 700, [[0, 0.2], [60, 1]], EASE.back) }] }));
  const bow = useAnimatedStyle(() => ({ transform: [{ translateY: kf(lock.t.value, 700, [[0, -9], [66, -9], [84, 0]], EASE.in) }] }));
  const land = useAnimatedStyle(() => ({ transform: [{ scale: kf(shield.t.value, 900, [[0, 0], [55, 1]], EASE.back) }, { rotate: `${kf(shield.t.value, 900, [[0, -30], [55, 0]], EASE.back)}deg` }] }));
  const tick = useAnimatedStyle(() => ({ transform: [{ scale: kf(shield.t.value, 900, [[45, 0], [85, 1]], EASE.back) }] }));
  return (
    <Quiet>
      <View style={{ height: 212, borderRadius: 24, backgroundColor: '#7c4dff', overflow: 'hidden', alignItems: 'center', marginBottom: 5, boxShadow: '0 5px 0 0 #5a2fd6' }}>
        <Pulse style={{ position: 'absolute', top: -34 }}>
          <View style={{ width: 280, height: 280, borderRadius: 140, borderWidth: 3, borderColor: 'rgba(255,255,255,0.22)' }} />
        </Pulse>
        <View style={{ width: 108, height: 190, marginTop: 11, borderRadius: 22, backgroundColor: '#191930', padding: 6 }}>
          <View style={{ flex: 1, borderRadius: 17, backgroundColor: '#f3efff', overflow: 'hidden' }}>
            <View style={{ position: 'absolute', left: 12, top: 26, width: 52, height: 68, borderRadius: 8, backgroundColor: '#ffffff', boxShadow: '0 2px 0 0 #cfc6f5' }}>
              <Lines widths={[36, 30, 38, 24]} />
            </View>
            <View style={{ position: 'absolute', left: 32, top: 46, width: 52, height: 68, borderRadius: 8, backgroundColor: '#ffffff', boxShadow: '0 2px 0 0 #cfc6f5' }}>
              <Lines widths={[38, 26, 36, 30]} />
            </View>
            {locked ? (
              <Animated.View style={[{ position: 'absolute', left: 28, top: 72 }, drop]}>
                <Animated.View style={[{ position: 'absolute' }, bow]}>
                  <LockBow size={42} color="#4b4b66" />
                </Animated.View>
                <LockBody size={42} />
              </Animated.View>
            ) : null}
            <View style={{ position: 'absolute', left: 12, right: 12, bottom: 16, height: 9, borderRadius: 5, backgroundColor: '#dcd5fb', overflow: 'hidden' }}>
              <View style={{ width: `${part * 100}%`, height: 9, borderRadius: 5, backgroundColor: '#22c55e' }} />
            </View>
            <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, height: 50, backgroundColor: 'rgba(124,77,255,0.22)', borderBottomWidth: 3, borderBottomColor: '#7c4dff' }, scan]} />
          </View>
        </View>
        {safe ? (
          <Animated.View style={[{ position: 'absolute', left: '56%', top: 100 }, land]}>
            <Svg width={90} height={100} viewBox="0 0 96 106">
              <Path d="M48 4l40 14v32c0 26-17 42-40 52C25 92 8 76 8 50V18z" fill="#22c55e" stroke="#ffffff" strokeWidth={7} strokeLinejoin="round" />
            </Svg>
            <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, tick]}>
              <Svg width={90} height={100} viewBox="0 0 96 106">
                <Path d="M30 52l13 13 24-27" fill="none" stroke="#ffffff" strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </Animated.View>
          </Animated.View>
        ) : null}
      </View>
    </Quiet>
  );
}
