import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedProps, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg';

import { onboardingArt } from '@/assets';
import { K, kp, Ms, T } from '@/components/kit';
import { INTRO_ROUTE, IntroFrame, IntroHeading, introLook, useIntroNav } from '@/components/onboarding/IntroFrame';
import { Breathing, HOP, Moves, POP, useElapsed } from '@/components/onboarding/introMotion';
import { ICON_ART } from '@/components/ui/ArtIcon';
import { useT, type StringKey } from '@/i18n';
import { isDark } from '@/theme';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';

const OLLIE_H = 228;
const STEPS: StringKey[] = ['intro.labStep1', 'intro.labStep2', 'intro.labStep3'];
/** How full the flask is after each step (of the inside's 31 points), and the burette reading at the end. */
const LEVELS = [0.3, 0.42, 0.54, 0.64];
const READING = 23.4;
const PINK = '#f472b6';
const GLASS = '#a9bccd';
const GREEN = '#22c55e';

const AnimatedRect = Animated.createAnimatedComponent(Rect);

/** A conical flask drawn in SVG. The liquid rises a little each step and turns pink at the end-point. */
function Flask({ at, end }: { at: number; end: boolean }) {
  const t = useT();
  const calm = useReducedMotion();
  const level = useSharedValue(LEVELS[at] * 31);
  useEffect(() => {
    const target = LEVELS[at] * 31;
    if (calm) {
      level.value = target;
      return;
    }
    level.value = withDelay(550, withTiming(target, { duration: 600, easing: Easing.out(Easing.back(2)) }));
    return () => cancelAnimation(level);
  }, [at, calm, level]);
  const liquid = useAnimatedProps(() => ({ y: 52 - level.value, height: level.value + 2 }));
  const inside = isDark() ? '#22243a' : '#f4f8fb';
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={t('intro.labFlask', { state: end ? t('intro.labPink') : t('intro.labClear') })} style={{ width: 44, height: 54 }}>
      <Svg width={44} height={54} viewBox="0 0 44 54">
        <Defs>
          <ClipPath id="introFlaskInside">
            <Path d="M16.5 21 L27.5 21 L41 50 Q41 52 39 52 L5 52 Q3 52 3 50 Z" />
          </ClipPath>
        </Defs>
        <Path d="M15 2 L29 2 L29 19 L44 50 Q44 54 40 54 L4 54 Q0 54 0 50 L15 19 Z" fill={GLASS} />
        <Path d="M17.5 4.5 L26.5 4.5 L26.5 21 L17.5 21 Z" fill={inside} />
        <G clipPath="url(#introFlaskInside)">
          <Rect x={0} y={0} width={44} height={54} fill={inside} />
          <AnimatedRect x={0} width={44} fill={end ? PINK : '#bfdcf5'} animatedProps={liquid} />
        </G>
      </Svg>
      {[12, 22, 17].map((x, i) => (
        <Moves key={x} frames={{ y: [0, -6, -12], opacity: [0, 1, 0] }} duration={1800} delay={i * 600} loop pointerEvents="none" style={{ position: 'absolute', left: x, bottom: 4, width: 3.5, height: 3.5, borderRadius: 2, backgroundColor: '#ffffff' }} />
      ))}
      {end ? <Moves frames={{ scale: [0.4, 1.7], opacity: [1, 0] }} duration={900} delay={900} pointerEvents="none" style={{ position: 'absolute', left: 7, top: 22, width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: PINK }} /> : null}
    </View>
  );
}

/** Intro 5 of 6: the Practical Lab. A titration to step through: the flask fills, turns pink, and the reading counts up. */
export default function IntroLabScreen() {
  const t = useT();
  const nav = useIntroNav({});
  const p = kp();
  const look = introLook('lab');
  const [at, setAt] = useState(1);
  const [n, setN] = useState(0);
  const end = at >= STEPS.length;
  const e = useElapsed(2100, end ? n : -1);
  const reading = end ? Math.min(READING, Math.max(0, ((e - 900) / 1100) * READING)) : 0;

  const next = () => {
    const nx = end ? 0 : at + 1;
    if (nx === STEPS.length) {
      haptic.success();
      playSound('success');
    } else {
      haptic.tap();
      playSound(nx === 0 ? 'back' : 'pick');
    }
    setAt(nx);
    setN((k) => k + 1);
  };

  const board = (
    <>
      <Moves frames={{ x: [-200, 0], opacity: [0, 1] }} duration={750} delay={300} style={{ position: 'absolute', left: -6, bottom: 34, zIndex: 2 }}>
        <Moves frames={HOP.frames} at={HOP.at} duration={650} trigger={end ? n : 0} origin="bottom">
          <Breathing delay={1300}>
            <Image source={onboardingArt.lab.source} contentFit="contain" style={{ width: OLLIE_H * onboardingArt.lab.ratio, height: OLLIE_H }} accessibilityLabel={t('intro.labArt')} />
          </Breathing>
        </Moves>
      </Moves>

      <Moves frames={POP} duration={550} delay={200} style={{ position: 'absolute', right: 16, top: 18, width: 218, zIndex: 3 }}>
        {/* A gentle float snapped to whole pixels: no sway or tilt, which would blur the card's text. */}
        <Moves frames={{ y: [0, -5, 0] }} duration={3600} delay={1000} loop ease="inOut" snap>
          <View style={{ backgroundColor: p.card, borderRadius: 24, padding: 14, gap: 10, boxShadow: '0 16px 36px rgba(10,90,60,0.14)' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View>
                <Flask at={at} end={end} />
                {/* A drop falls in from the burette at each step. */}
                {n > 0 ? (
                  <Moves key={n} frames={{ y: [-14, 2, 18], opacity: [1, 1, 0] }} duration={520} ease="in" pointerEvents="none" style={{ position: 'absolute', left: 18, top: -10, width: 8, height: 8, borderRadius: 4, borderTopRightRadius: 0, transform: [{ rotate: '-45deg' }], backgroundColor: at >= 2 ? '#f9a8d4' : '#9cc8ee' }} />
                ) : null}
              </View>
              <View style={{ flexShrink: 1 }}>
                <T k="tag" size={10} lh={13} w="900" color={look.accent} numberOfLines={1} style={{ letterSpacing: 0.4 }} maxFontSizeMultiplier={1}>
                  {t('intro.labTag')}
                </T>
                <T k="b" size={15} lh={19} w="900" maxFontSizeMultiplier={1.1}>
                  {t('intro.labTitration')}
                </T>
              </View>
            </View>
            {STEPS.map((key, i) => {
              const done = i < at;
              const now = i === at;
              return (
                <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Moves frames={{ scale: [0.6, 1.22, 1] }} duration={450} trigger={done && i === at - 1 ? n : 0}>
                    <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: done ? GREEN : now ? look.accent : p.track, alignItems: 'center', justifyContent: 'center' }}>
                      {done ? (
                        <Ms name="check" size={16} color="#ffffff" fill />
                      ) : (
                        <T k="lbl" size={12} lh={16} w="900" color={now ? '#ffffff' : p.mute} maxFontSizeMultiplier={1}>
                          {String(i + 1)}
                        </T>
                      )}
                    </View>
                  </Moves>
                  <T k="sm" size={13} lh={17} w={now ? '900' : '700'} color={done || now ? p.text : p.mute} style={{ flexShrink: 1 }} maxFontSizeMultiplier={1.2}>
                    {t(key)}
                  </T>
                </View>
              );
            })}
            <Pressable accessibilityRole="button" onPress={next} style={({ pressed }) => ({ height: 38, borderRadius: 12, backgroundColor: p.mintBg, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.97 : 1 }] })}>
              <T k="lbl" size={13} lh={17} w="900" color={p.mintInk} maxFontSizeMultiplier={1.2}>
                {end ? t('intro.labAgain') : t('intro.labNext')}
              </T>
            </Pressable>
          </View>
        </Moves>
      </Moves>

      <Moves frames={POP} duration={500} delay={1000} style={{ position: 'absolute', right: 26, top: 262, zIndex: 3 }}>
        <View style={{ height: 40, paddingHorizontal: 14, borderRadius: 14, backgroundColor: K.ink, flexDirection: 'row', alignItems: 'center', gap: 6, transform: [{ rotate: '-4deg' }], boxShadow: '0 6px 16px rgba(20,20,43,0.18)' }}>
          <Moves frames={{ rotateY: [0, 360] }} duration={2600} loop ease="linear" perspective={200}>
            <Image source={ICON_ART.chemistry} contentFit="contain" style={{ width: 24, height: 24 }} accessible={false} />
          </Moves>
          <T k="lbl" size={14} lh={18} w="900" color="#ffffff" maxFontSizeMultiplier={1}>
            {t('intro.lab3d')}
          </T>
        </View>
      </Moves>

      <Moves frames={POP} duration={450} delay={1150} style={{ position: 'absolute', right: 20, top: 330, zIndex: 3 }}>
        <Moves frames={{ scale: [0.6, 1.22, 1] }} duration={450} trigger={end ? n : 0}>
          <View accessible accessibilityLabel={end ? t('intro.labReading', { value: READING.toFixed(2) }) : t('intro.labTakeReading')} style={{ height: 38, paddingLeft: 6, paddingRight: 12, borderRadius: 999, backgroundColor: p.card, flexDirection: 'row', alignItems: 'center', gap: 6, transform: [{ rotate: '3deg' }], boxShadow: '0 6px 16px rgba(20,20,43,0.10)' }}>
            <Image source={ICON_ART['ui-done']} contentFit="contain" style={{ width: 26, height: 26 }} />
            <T k="lbl" size={13} lh={17} w="900" color={look.accent} style={{ fontVariant: ['tabular-nums'] }} maxFontSizeMultiplier={1}>
              {end ? t('intro.labReading', { value: reading.toFixed(2) }) : t('intro.labTakeReading')}
            </T>
          </View>
        </Moves>
      </Moves>
    </>
  );

  return (
    <IntroFrame
      slide="lab"
      {...nav}
      board={board}
      eyebrowArt={onboardingArt.flask}
      eyebrow={t('intro.labEyebrow')}
      title={<IntroHeading first={t('intro.labTitle')} second={t('intro.labAccent')} color={look.accent} />}
      body={t('intro.labBody')}
      cta={t('intro.continue')}
      next={INTRO_ROUTE.streak}
      nextColor={introLook('streak').stage}
    />
  );
}
