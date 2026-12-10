import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { onboardingArt } from '@/assets';
import { K, kp, T } from '@/components/kit';
import { INTRO_ROUTE, IntroFrame, IntroHeading, introLook, Sticker, useIntroNav } from '@/components/onboarding/IntroFrame';
import { Breathing, DrawStroke, HOP, Moves, SHAKE } from '@/components/onboarding/introMotion';
import { GameIcon } from '@/components/ui/GameIcon';
import { useT, type StringKey } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';

const OLLIE_H = 160;
const OPTIONS: StringKey[] = ['intro.practiseOxygen', 'intro.practiseCo2', 'intro.practiseNitrogen', 'intro.practiseHydrogen'];
const RIGHT = 1;
const GOOD = '#22c55e';
const BAD = '#e11d48';
/** The sample paper's clock starts at 12:40 and counts down while the slide is open. */
const START_SECONDS = 760;

function Clock() {
  const t = useT();
  const calm = useReducedMotion();
  const [left, setLeft] = useState(START_SECONDS);
  useEffect(() => {
    if (calm) return;
    const t0 = Date.now();
    const id = setInterval(() => setLeft(Math.max(0, START_SECONDS - Math.floor((Date.now() - t0) / 1000))), 250);
    return () => clearInterval(id);
  }, [calm]);
  const clock = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
  return (
    <View accessible accessibilityLabel={t('intro.practiseTimeLeft', { time: clock })} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
      <Moves frames={{ rotate: [0, -12, 10, 0, 0] }} at={[0, 0.1, 0.2, 0.3, 1]} duration={1000} loop ease="linear">
        <Image source={onboardingArt.timer} contentFit="contain" style={{ width: 20, height: 20 }} />
      </Moves>
      <T k="lbl" size={12} lh={16} w="900" style={{ fontVariant: ['tabular-nums'] }} maxFontSizeMultiplier={1.1}>
        {clock}
      </T>
    </View>
  );
}

/** The marker's stamp: a green tick or a red cross, drawn in a circle. */
function Stamp({ good }: { good: boolean }) {
  const t = useT();
  const c = good ? GOOD : BAD;
  return (
    <Moves frames={{ scale: [1.8, 0.9, 1], opacity: [0, 1, 1] }} at={[0, 0.6, 1]} duration={420} style={{ position: 'absolute', right: -16, top: -22, transform: [{ rotate: good ? '-10deg' : '8deg' }] }}>
      <View accessible accessibilityRole="image" accessibilityLabel={good ? t('intro.practiseMarkedRight') : t('intro.practiseMarkedWrong')}>
        <Svg width={70} height={70} viewBox="0 0 70 70">
          <Circle cx={35} cy={35} r={30} fill="#ffffff" />
          <DrawStroke cx={35} cy={35} r={30} length={189} color={c} width={4} duration={420} />
          {good ? (
            <DrawStroke d="M20 36 L31 47 L51 24" length={47} color={c} width={7} delay={220} duration={380} />
          ) : (
            <>
              <DrawStroke d="M24 24 L46 46" length={32} color={c} width={7} delay={200} duration={240} />
              <DrawStroke d="M46 24 L24 46" length={32} color={c} width={7} delay={350} duration={240} />
            </>
          )}
        </Svg>
      </View>
    </Moves>
  );
}

/** Intro 4 of 6: exam-style practice. A sample question to answer: the paper is marked with a stamp and the reason why. */
export default function IntroPractiseScreen() {
  const t = useT();
  const nav = useIntroNav({});
  const p = kp();
  const look = introLook('practise');
  const [pick, setPick] = useState<number | null>(null);
  const [n, setN] = useState(0);
  const good = pick === RIGHT;
  const bad = pick !== null && !good;

  const answer = (i: number) => {
    if (i === RIGHT) {
      haptic.success();
      playSound('correct');
    } else {
      haptic.error();
      playSound('wrong');
    }
    setPick(i);
    setN((k) => k + 1);
  };

  const board = (
    <>
      {[
        { left: 44, top: 26, rotate: 11, opacity: 0.55, delay: 300 },
        { left: 40, top: 22, rotate: 5, opacity: 0.8, delay: 200 },
      ].map((s) => (
        <Moves key={s.rotate} frames={{ rotate: [-1.5, s.rotate], opacity: [0, s.opacity] }} duration={700} delay={s.delay} pointerEvents="none" style={{ position: 'absolute', left: s.left, top: s.top, width: 270, height: 300, borderRadius: 24, backgroundColor: p.card, zIndex: 1 }} />
      ))}

      <Moves frames={{ y: [-260, 10, 0], rotate: [-8, 0, 0], opacity: [0, 1, 1] }} at={[0, 0.7, 1]} duration={700} delay={100} style={{ position: 'absolute', left: 18, top: 14, width: 282, zIndex: 2 }}>
        <Moves frames={good ? { scale: [1, 1.05, 0.98, 1] } : bad ? SHAKE : { x: [0, 0] }} duration={good ? 500 : 450} trigger={n}>
          <View style={{ backgroundColor: p.card, borderRadius: 24, padding: 14, gap: 8, transform: [{ rotate: '-1.5deg' }], boxShadow: '0 16px 36px rgba(110,80,0,0.14)' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <T k="tag" size={11} lh={14} w="900" color={look.accent} maxFontSizeMultiplier={1.1}>
                {t('intro.practiseTag')}
              </T>
              <Clock />
            </View>
            <T k="b" size={16} lh={21} w="900" maxFontSizeMultiplier={1.2}>
              {t('intro.practiseQ')}
            </T>
            {OPTIONS.map((key, i) => {
              const on = pick === i;
              const showOk = pick !== null && i === RIGHT;
              const showBad = on && i !== RIGHT;
              return (
                <Moves key={key} frames={{ x: [60, 0], opacity: [0, 1] }} duration={550} delay={550 + i * 100}>
                  {showOk && bad ? <Moves frames={{ opacity: [0, 0.9, 0] }} duration={1000} delay={450} loop ease="inOut" pointerEvents="none" style={{ position: 'absolute', left: -4, right: -4, top: -4, bottom: -4, borderRadius: 15, backgroundColor: 'rgba(34,197,94,0.28)' }} /> : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t(key)}
                    accessibilityState={{ selected: on }}
                    onPress={() => answer(i)}
                    style={{ height: 40, borderRadius: 12, borderWidth: showOk || showBad ? 2 : 1.5, borderColor: showOk ? GOOD : showBad ? BAD : p.line, backgroundColor: showOk ? '#ecfdf3' : showBad ? '#fff1f3' : p.card, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10 }}
                  >
                    <View style={{ width: 24, height: 24, borderRadius: 7, backgroundColor: showOk ? GOOD : showBad ? BAD : p.track, alignItems: 'center', justifyContent: 'center' }}>
                      <T k="lbl" size={12} lh={16} w="900" color={showOk || showBad ? '#ffffff' : p.sub} maxFontSizeMultiplier={1}>
                        {showOk ? '✓' : showBad ? '✕' : 'ABCD'[i]}
                      </T>
                    </View>
                    <T k="b" size={14} lh={18} w="800" color={showOk || showBad ? '#191930' : p.text} style={{ flexShrink: 1 }} maxFontSizeMultiplier={1.2}>
                      {t(key)}
                    </T>
                  </Pressable>
                </Moves>
              );
            })}
            {pick !== null ? (
              <Moves key={n} frames={{ y: [6, 0], opacity: [0, 1] }} duration={350}>
                <T k="sm" size={12} lh={16} w="800" color={good ? p.mintInk : p.roseInk} maxFontSizeMultiplier={1.2}>
                  {good ? t('intro.practiseRight') : t('intro.practiseWrong')}
                </T>
              </Moves>
            ) : null}
            {pick !== null ? <Stamp key={n} good={good} /> : null}
            {good ? (
              <Moves key={`xp${n}`} frames={{ y: [10, -4, -44], scale: [0.6, 1.1, 1], opacity: [0, 1, 0] }} at={[0, 0.25, 1]} duration={1400} pointerEvents="none" style={{ position: 'absolute', right: 50, top: -4 }}>
                <View style={{ height: 30, paddingLeft: 4, paddingRight: 10, borderRadius: 999, backgroundColor: K.ink, flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                  <GameIcon name="bolt" size={22} />
                  <T k="lbl" size={13} lh={17} color="#ffffff" maxFontSizeMultiplier={1}>
                    +10 XP
                  </T>
                </View>
              </Moves>
            ) : null}
          </View>
        </Moves>
      </Moves>

      <Sticker art={onboardingArt.paper} label={t('intro.practiseSticker')} color={look.accent} rotate={7} delay={1.2} bob={3.1} style={{ right: 6, top: 180 }} />

      <Moves frames={{ y: [180, -8, 0], opacity: [0, 1, 1] }} at={[0, 0.7, 1]} duration={800} delay={900} style={{ position: 'absolute', right: -4, bottom: 32, zIndex: 4 }}>
        <Moves frames={good ? HOP.frames : bad ? { rotate: [0, -9, -9, 0], y: [0, 4, 4, 0] } : { y: [0, 0] }} at={good ? HOP.at : bad ? [0, 0.2, 0.75, 1] : undefined} duration={good ? 650 : 900} trigger={n} origin="bottom">
          <Breathing delay={1800}>
            <Image source={onboardingArt.exam.source} contentFit="contain" style={{ width: OLLIE_H * onboardingArt.exam.ratio, height: OLLIE_H }} accessibilityLabel={t('intro.practiseArt')} />
          </Breathing>
        </Moves>
      </Moves>
    </>
  );

  return (
    <IntroFrame
      slide="practise"
      {...nav}
      board={board}
      eyebrowArt={onboardingArt.paper}
      eyebrow={t('intro.practiseEyebrow')}
      title={<IntroHeading first={t('intro.practiseTitle')} second={t('intro.practiseAccent')} color={look.accent} />}
      body={t('intro.practiseBody')}
      cta={t('intro.continue')}
      next={INTRO_ROUTE.lab}
      nextColor={introLook('lab').stage}
    />
  );
}
