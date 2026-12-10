import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Btn, IconBtn, K, kp, LinkBtn, T } from '@/components/kit';
import { BOB, Moves, POP, RISE } from '@/components/onboarding/introMotion';
import { useT } from '@/i18n';
import { isDark } from '@/theme';

/** The six intro slides, in order. "Hi, I’m Ollie" (the setup) comes after the last one. */
export const INTRO = ['welcome', 'path', 'tutor', 'practise', 'lab', 'streak'] as const;
export type IntroKey = (typeof INTRO)[number];
export const INTRO_STEPS = INTRO.length;
export const INTRO_ROUTE: Record<IntroKey, Href> = {
  welcome: '/(auth)/welcome',
  path: '/(auth)/intro-path',
  tutor: '/(auth)/intro-tutor',
  practise: '/(auth)/intro-practise',
  lab: '/(auth)/intro-lab',
  streak: '/(auth)/intro-streak',
};

/** Each slide is its own soft room: the stage colour, a deeper blob colour, and the colour of its eyebrow and second title line. */
const LOOK: Record<IntroKey, { light: [string, string, string]; dark: [string, string, string] }> = {
  welcome: { light: ['#efe9ff', '#e2d7ff', '#5b2fd6'], dark: ['#1f1a38', '#2a2350', '#c9b6ff'] },
  path: { light: ['#e4f1ff', '#cfe5ff', '#1d5fbf'], dark: ['#142238', '#1b2f4d', '#8fc1ff'] },
  tutor: { light: ['#fbebf6', '#f5d5ec', '#a0267f'], dark: ['#2a1626', '#3a1e34', '#f5a3dc'] },
  practise: { light: ['#fff5da', '#ffe9a8', '#8a5a00'], dark: ['#2b2410', '#3a3014', '#ffd36b'] },
  lab: { light: ['#e2f7ee', '#c9efdd', '#0f6b46'], dark: ['#10291f', '#163a2b', '#6ee7b7'] },
  streak: { light: ['#ffece1', '#ffd8c2', '#a3410f'], dark: ['#2e1c12', '#40271a', '#ffb27a'] },
};
export function introLook(key: IntroKey) {
  const [stage, deep, accent] = isDark() ? LOOK[key].dark : LOOK[key].light;
  return { stage, deep, accent };
}

/** The picture area is drawn on a 390 × 430 board, then scaled to fit the phone (the white panel overlaps its last 28). */
export const BOARD_W = 390;
export const BOARD_H = 430;

/** The progress bar: one segment a slide, the current one filling up as the slide opens. */
function Progress({ step }: { step: number }) {
  const t = useT();
  const off = isDark() ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.85)';
  return (
    <View accessible accessibilityLabel={t('intro.step', { n: step, total: INTRO_STEPS })} style={{ flex: 1, flexDirection: 'row', gap: 5, paddingHorizontal: 6 }}>
      {INTRO.map((k, i) => (
        <View key={k} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i + 1 < step ? K.violet : off, overflow: 'hidden' }}>
          {i + 1 === step ? <Moves frames={{ scaleX: [0, 1] }} duration={700} delay={550} origin="left" style={{ flex: 1, backgroundColor: K.violet, borderRadius: 3 }} /> : null}
        </View>
      ))}
    </View>
  );
}

/** A soft light sweeping across the big button now and then. */
function Shine() {
  const [w, setW] = useState(0);
  return (
    <View pointerEvents="none" onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      {w ? (
        <Moves frames={{ x: [-w * 0.5, w * 1.1, w * 1.1] }} at={[0, 0.45, 1]} duration={3400} delay={1800} loop ease="inOut" style={{ position: 'absolute', top: 0, bottom: 0, width: w * 0.45 }}>
          <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.34)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0.3 }} end={{ x: 1, y: 0.7 }} style={{ flex: 1 }} />
        </Moves>
      ) : null}
    </View>
  );
}

/** A white sticker pill with a 3D picture: pops in, then floats. */
export function Sticker({ art, label, color, rotate = 0, delay = 1, bob = 3.2, style }: { art: number; label: string; color?: string; rotate?: number; delay?: number; bob?: number; style?: StyleProp<ViewStyle> }) {
  const p = kp();
  return (
    <Moves frames={POP} duration={500} delay={delay * 1000} style={[{ position: 'absolute', zIndex: 3 }, style]}>
      <Moves frames={BOB} duration={bob * 1000} delay={delay * 1000 + 500} loop ease="inOut">
        <View style={{ height: 38, paddingLeft: 6, paddingRight: 12, borderRadius: 999, backgroundColor: p.card, flexDirection: 'row', alignItems: 'center', gap: 6, transform: [{ rotate: `${rotate}deg` }], boxShadow: '0 6px 16px rgba(20,20,43,0.12)' }}>
          <Image source={art} contentFit="contain" style={{ width: 26, height: 26 }} />
          <T k="lbl" w="900" color={color ?? p.text} maxFontSizeMultiplier={1}>
            {label}
          </T>
        </View>
      </Moves>
    </Moves>
  );
}

/** The two-line slide title: the plain line, then the coloured one. */
export function IntroHeading({ first, second, color, secondNode }: { first: string; second: string; color: string; secondNode?: ReactNode }) {
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={`${first} ${second}`}>
      <T k="h1" size={30} lh={35} style={{ letterSpacing: -0.4 }}>
        {first}
      </T>
      {secondNode ?? (
        <T k="h1" size={30} lh={35} color={color} style={{ letterSpacing: -0.4 }}>
          {second}
        </T>
      )}
    </View>
  );
}

/** Back arrow and Skip for slides 2 to 6 (the last one has no Skip). */
export function useIntroNav({ skip = true }: { skip?: boolean }) {
  const router = useRouter();
  const t = useT();
  return {
    left: <IconBtn icon="arrow_back" label={t('intro.back')} onPress={() => router.back()} />,
    right: skip ? <LinkBtn label={t('intro.skip')} color={kp().text} onPress={() => router.push(INTRO_ROUTE.streak)} /> : <View style={{ width: 44, height: 44 }} />,
  };
}

/**
 * The frame every intro slide shares: the slide's colour full-bleed, the top bar (left, progress, right), the picture
 * board scaled to the room left over, and the white panel that rises over it with the eyebrow, title, line and button.
 * The button pours the next slide's colour out over the screen, then moves on.
 */
export function IntroFrame({
  slide,
  left,
  right,
  board,
  eyebrowArt,
  eyebrow,
  title,
  body,
  extra,
  cta,
  next,
  nextColor,
  below,
}: {
  slide: IntroKey;
  left: ReactNode;
  right: ReactNode;
  /** The picture: absolutely placed things on the 390 × 430 board. */
  board: ReactNode;
  eyebrowArt: number;
  eyebrow: string;
  title: ReactNode;
  body: string;
  extra?: ReactNode;
  cta: string;
  next: Href;
  /** The colour poured over the screen on the way to `next` (the next slide's stage). */
  nextColor: string;
  below?: ReactNode;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const calm = useReducedMotion();
  const look = introLook(slide);
  const p = kp();
  const [box, setBox] = useState({ w: BOARD_W, h: BOARD_H });
  const [pouring, setPouring] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => (timer.current ? clearTimeout(timer.current) : undefined), []);
  // Coming back to this slide: take the poured colour away again.
  useFocusEffect(useCallback(() => setPouring(false), []));

  const go = () => {
    if (calm) {
      router.push(next);
      return;
    }
    setPouring(true);
    timer.current = setTimeout(() => router.push(next), 470);
  };

  // The board must rest at exactly 1x on whole pixels, or iOS resamples every word on it and the cards look blurry. So it
  // is drawn at 1x (cropping a little off its top on shorter phones) and only shrinks when the phone is really too small.
  const fit = Math.min(box.w / BOARD_W, box.h / BOARD_H);
  const scale = fit >= 0.88 ? 1 : fit;
  const pourX = width * 0.86;
  const pourY = height - insets.bottom - 50;
  const r = Math.hypot(Math.max(pourX, width - pourX), Math.max(pourY, height - pourY));

  return (
    <View style={{ flex: 1, backgroundColor: look.stage }}>
      <View style={{ paddingTop: insets.top, zIndex: 5 }}>
        <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingTop: 6 }}>
          {left}
          <Progress step={INTRO.indexOf(slide) + 1} />
          {right}
        </View>
      </View>

      <View style={{ flex: 1, minHeight: 120, overflow: 'hidden' }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        <View
          style={{ position: 'absolute', width: BOARD_W, height: BOARD_H, left: Math.round((box.w - BOARD_W * scale) / 2), top: Math.round(box.h - BOARD_H * scale), transform: scale === 1 ? [] : [{ scale }], transformOrigin: 'top left' }}
        >
          <Moves frames={{ scale: [1, 1.03, 0.98, 1] }} duration={11000} loop ease="inOut" pointerEvents="none" style={{ position: 'absolute', width: 360, height: 360, left: 15, top: 34, borderRadius: 999, backgroundColor: look.deep }} />
          <Moves frames={BOB} duration={7000} loop ease="inOut" pointerEvents="none" style={{ position: 'absolute', width: 140, height: 140, left: -50, top: -16, borderRadius: 999, backgroundColor: look.deep, opacity: 0.7 }} />
          <Moves frames={{ rotate: [0, 360] }} duration={60000} loop ease="linear" pointerEvents="none" style={{ position: 'absolute', width: 280, height: 280, left: 55, top: 74, borderRadius: 999, borderWidth: 2, borderStyle: 'dashed', borderColor: isDark() ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.9)' }} />
          {board}
        </View>
      </View>

      <Moves frames={{ y: [140, 0] }} duration={750} delay={150} style={{ marginTop: -28, zIndex: 6 }}>
        <View style={{ backgroundColor: p.card, borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingHorizontal: 24, paddingTop: 24, paddingBottom: Math.max(insets.bottom, 12) + 8, gap: 10, boxShadow: '0 -10px 30px rgba(20,20,43,0.07)' }}>
          <View style={{ width: '100%', maxWidth: 448, alignSelf: 'center', gap: 10 }}>
            <Moves frames={RISE} duration={600} delay={450} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Image source={eyebrowArt} contentFit="contain" style={{ width: 24, height: 24, borderRadius: slide === 'welcome' ? 7 : 0 }} />
              <T k="tag" size={12} lh={16} w="900" color={look.accent} style={{ letterSpacing: 1 }}>
                {eyebrow}
              </T>
            </Moves>
            <Moves frames={RISE} duration={600} delay={550}>
              {title}
            </Moves>
            <Moves frames={RISE} duration={600} delay={680}>
              <T k="b" size={16} lh={23} color={p.sub}>
                {body}
              </T>
            </Moves>
            {extra ? (
              <Moves frames={RISE} duration={600} delay={780}>
                {extra}
              </Moves>
            ) : null}
            <Moves frames={RISE} duration={600} delay={850} style={{ marginTop: 6 }}>
              <Btn label={cta} tone="violet" trailingIcon="arrow_forward" onPress={go} under={<Shine />} />
            </Moves>
            {below ? (
              <Moves frames={RISE} duration={600} delay={950}>
                {below}
              </Moves>
            ) : null}
          </View>
        </View>
      </Moves>

      {pouring ? (
        <Moves
          frames={{ scale: [0, 1] }}
          duration={480}
          ease="inOut"
          pointerEvents="none"
          style={{ position: 'absolute', zIndex: 20, left: pourX - r, top: pourY - r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: nextColor }}
        />
      ) : null}
    </View>
  );
}
