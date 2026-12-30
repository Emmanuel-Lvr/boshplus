import { Image, type ImageSource } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { Btn, IconBtn, K, kp, LinkBtn, Ms, T } from '@/components/kit';
import { Moves, POP, RISE } from '@/components/onboarding/introMotion';
import { FX, SetupFxProvider, useSetupFx, type SlotKey, emoteArt } from '@/components/setup/fx';
import { SetupCard } from '@/components/setup/SetupCard';
import { GameIcon } from '@/components/ui/GameIcon';
import { JOURNEY_ROUTE, journeyPercent, SETUP_STEP_XP, type JourneyScreen } from '@/data/onboarding';
import { useT } from '@/i18n';
import { useDraftPath, useOnboardingStore, useSetupXp } from '@/store/onboarding';
import { isDark } from '@/theme';

/** The sign-in screens that are not setup steps: log in, the 6-digit code, the password reset and bringing progress back. */
export type AuthRoom = 'login' | 'verify' | 'reset' | 'restore';
const isAuthRoom = (step: string): step is AuthRoom => step === 'login' || step === 'verify' || step === 'reset' || step === 'restore';

/** Each step is its own soft room, like the intro slides: the stage colour and a deeper blob colour. */
const ROOMS: Record<JourneyScreen | 'journey' | AuthRoom, { light: [string, string]; dark: [string, string] }> = {
  journey: { light: ['#efe9ff', '#e2d7ff'], dark: ['#1f1a38', '#2a2350'] },
  path: { light: ['#e4f0ff', '#d3e6ff'], dark: ['#142238', '#1b2f4d'] },
  level: { light: ['#ffe9f2', '#ffd6e6'], dark: ['#2a1626', '#3a1e34'] },
  status: { light: ['#fff3d1', '#ffe7a6'], dark: ['#2b2410', '#3a3014'] },
  target: { light: ['#ffe9da', '#ffd6bb'], dark: ['#2e1c12', '#40271a'] },
  year: { light: ['#e2f7ec', '#c9efd9'], dark: ['#10291f', '#163a2b'] },
  specialty: { light: ['#e2f7ec', '#c9efd9'], dark: ['#10291f', '#163a2b'] },
  subjects: { light: ['#e9e7ff', '#d9d5ff'], dark: ['#1c1a3a', '#26234d'] },
  avatar: { light: ['#ffe6ef', '#ffd1e2'], dark: ['#2a1622', '#3a1e2f'] },
  account: { light: ['#efe9ff', '#e2d7ff'], dark: ['#1f1a38', '#2a2350'] },
  login: { light: ['#e4f0ff', '#d3e6ff'], dark: ['#142238', '#1b2f4d'] },
  verify: { light: ['#efe9ff', '#e2d7ff'], dark: ['#1f1a38', '#2a2350'] },
  reset: { light: ['#fff3d1', '#ffe7a6'], dark: ['#2b2410', '#3a3014'] },
  restore: { light: ['#e2f7ec', '#c9efd9'], dark: ['#10291f', '#163a2b'] },
};
export function roomOf(key: JourneyScreen | 'journey' | AuthRoom) {
  const [stage, deep] = isDark() ? ROOMS[key].dark : ROOMS[key].light;
  return { stage, deep };
}

/** The hero is drawn on a 390 × 250 board and scaled to the room left over (the white sheet overlaps its last 28). */
const BOARD_W = 390;
const BOARD_H = 250;
const DIGIT_H = 18;
const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/** What the bar and the counter last showed, so the next screen rolls on from there instead of from zero. */
const shown = { percent: 0, xp: 0 };

/** One odometer column: rolls to its digit after the coin has landed. */
function Digit({ value, delay, hidden }: { value: number; delay: number; hidden?: boolean }) {
  const calm = useReducedMotion();
  const y = useSharedValue(-value * DIGIT_H);
  useEffect(() => {
    y.value = calm ? -value * DIGIT_H : withDelay(delay, withTiming(-value * DIGIT_H, { duration: 800 }));
  }, [calm, delay, value, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <View style={{ height: DIGIT_H, width: hidden ? 0 : 9, overflow: 'hidden' }}>
      <Animated.View style={style}>
        {DIGITS.map((d) => (
          <T key={d} k="lbl" size={13} lh={DIGIT_H} w="900" center maxFontSizeMultiplier={1}>
            {String(d)}
          </T>
        ))}
      </Animated.View>
    </View>
  );
}

/** The XP counter in the top bar: the XP icon bumps and the digits roll when a coin arrives. */
function XpPill() {
  const t = useT();
  const fx = useSetupFx();
  const xp = useSetupXp();
  const [from] = useState(shown.xp);
  useEffect(() => {
    shown.xp = xp;
  }, [xp]);
  const delay = xp > from || (fx?.beat ?? 0) > 0 ? FX.roll : 0;
  const tens = Math.floor(xp / 10) % 10;
  return (
    <View ref={fx?.slot('xp')} collapsable={false} accessible accessibilityLabel={t('setup.xpSoFar', { n: xp })} style={{ height: 32, paddingLeft: 4, paddingRight: 10, borderRadius: 16, backgroundColor: kp().card, boxShadow: '0 4px 10px rgba(20,20,43,0.08)', flexDirection: 'row', alignItems: 'center', gap: 3 }}>
      <Moves frames={{ scale: [1, 1.4, 0.95, 1], rotate: [0, -14, 6, 0] }} duration={500} delay={FX.wake - 50} trigger={xp > from ? xp : 0}>
        <GameIcon name="bolt" size={24} />
      </Moves>
      <View style={{ flexDirection: 'row' }}>
        {xp >= 100 ? <Digit value={Math.floor(xp / 100) % 10} delay={delay} /> : null}
        <Digit value={tens} delay={delay} hidden={xp < 10} />
        <Digit value={xp % 10} delay={delay} />
      </View>
      <T k="lbl" size={12} lh={DIGIT_H} w="900" color={kp().sub} maxFontSizeMultiplier={1} style={{ marginLeft: 2 }}>
        XP
      </T>
    </View>
  );
}

/** One bar for the whole setup: it fills to this step's share as the screen opens, and again once an answer lands. */
function Progress({ step }: { step: JourneyScreen }) {
  const t = useT();
  const fx = useSetupFx();
  const calm = useReducedMotion();
  const family = useOnboardingStore((s) => s.family);
  const level = useOnboardingStore((s) => s.level);
  const status = useOnboardingStore((s) => s.status);
  const percent = journeyPercent(step, { family, level, status });
  const w = useSharedValue(shown.percent);
  const beat = fx?.beat ?? 0;
  useEffect(() => {
    shown.percent = percent;
    w.value = calm ? percent : withDelay(beat > 0 ? FX.fill : 500, withTiming(percent, { duration: 700 }));
  }, [beat, calm, percent, w]);
  const style = useAnimatedStyle(() => ({ width: `${w.value}%` }));
  return (
    <View accessible accessibilityLabel={t('setup.progress', { n: percent })} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: isDark() ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.85)', overflow: 'hidden', marginHorizontal: 4 }}>
      <Animated.View style={[{ height: 8, borderRadius: 4, backgroundColor: K.violet, overflow: 'hidden' }, style]}>
        <Moves frames={{ x: [-60, 300, 300] }} at={[0, 0.45, 1]} duration={2400} delay={2200} loop ease="inOut" style={{ position: 'absolute', top: 0, bottom: 0, width: 40, backgroundColor: 'rgba(255,255,255,0.55)' }} />
      </Animated.View>
    </View>
  );
}

/** Back, the bar, the XP counter and Skip. Being on screen also records the step to resume at. */
function TopBar({ step, onSkip }: { step: JourneyScreen; onSkip?: () => void }) {
  const t = useT();
  const router = useRouter();
  const draftPath = useDraftPath();
  const setAt = useOnboardingStore((s) => s.setAt);
  // Braces matter: the saved store's setter returns a promise, which must not be taken for a clean-up function.
  useFocusEffect(
    useCallback(() => {
      setAt(step);
    }, [setAt, step]),
  );
  // Skipping is only possible once the academic path is decided: everything after it is optional. Account creation is not.
  const canSkip = draftPath && step !== 'path' && step !== 'level' && step !== 'account';
  return (
    <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingTop: 6 }}>
      <IconBtn icon="arrow_back" label={t('setup.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/(auth)/journey'))} />
      <Progress step={step} />
      <XpPill />
      {canSkip ? (
        <LinkBtn label={t('intro.skip')} color={kp().text} accessibilityLabel={t('setup.skipAll')} onPress={onSkip ?? (() => router.push(JOURNEY_ROUTE.subjects as never))} />
      ) : (
        <View style={{ width: 8 }} />
      )}
    </View>
  );
}

/** Log-in's top bar: only the way back (no setup progress, XP or Skip, and nothing recorded as a setup step). */
function PlainBar() {
  const t = useT();
  const router = useRouter();
  return (
    <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingTop: 6 }}>
      <IconBtn icon="arrow_back" label={t('setup.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/(auth)/journey'))} />
    </View>
  );
}

/** A soft light sweeping across the big button now and then. */
export function Shine({ delay = 2000 }: { delay?: number }) {
  const [w, setW] = useState(0);
  return (
    <View pointerEvents="none" onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      {w ? (
        <Moves frames={{ x: [-w * 0.5, w * 1.1, w * 1.1] }} at={[0, 0.45, 1]} duration={3400} delay={delay} loop ease="inOut" style={{ position: 'absolute', top: 0, bottom: 0, width: w * 0.45 }}>
          <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.34)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0.3 }} end={{ x: 1, y: 0.7 }} style={{ flex: 1 }} />
        </Moves>
      ) : null}
    </View>
  );
}

/** Ollie in the corner of the room: pops in, breathes, hops when an answer lands, and pops a little bubble. */
function Ollie({ pose }: { pose: ImageSource | number }) {
  const fx = useSetupFx();
  const beat = fx?.beat ?? 0;
  return (
    <>
      <Moves frames={{ y: [0, 0, -24, 0, 0], scaleX: [1, 1.1, 0.94, 1.06, 1], scaleY: [1, 0.9, 1.07, 0.94, 1] }} at={[0, 0.2, 0.5, 0.8, 1]} duration={620} delay={FX.land + 60} trigger={beat} origin="bottom" style={{ position: 'absolute', right: -12, bottom: 30, zIndex: 4 }}>
        <Moves frames={POP} duration={500} delay={750} origin="bottom">
          <Moves frames={{ scaleX: [1, 1.02, 1], scaleY: [1, 0.985, 1] }} duration={3400} delay={1400} loop ease="inOut" origin="bottom">
            <Image source={pose} contentFit="contain" style={{ height: 124, width: 124 }} accessibilityLabel="Professor Ollie" />
          </Moves>
        </Moves>
      </Moves>
      {fx?.emote ? (
        <Moves
          key={beat}
          frames={{ scale: [0, 1.25, 1, 1, 1], opacity: [0, 1, 1, 1, 0], y: [12, 0, 0, -6, -30] }}
          at={[0, 0.18, 0.28, 0.75, 1]}
          duration={1800}
          delay={FX.land + 100}
          trigger={beat}
          pointerEvents="none"
          style={{ position: 'absolute', left: 300, top: 64, zIndex: 5, width: 40, height: 40, borderRadius: 20, backgroundColor: kp().card, boxShadow: '0 8px 18px rgba(20,20,43,0.16)', alignItems: 'center', justifyContent: 'center', opacity: 0 }}
        >
          {emoteArt(fx.emote.icon) ? <Image source={emoteArt(fx.emote.icon)} contentFit="contain" style={{ width: 28, height: 28 }} accessible={false} /> : <Ms name={fx.emote.icon} size={23} color={fx.emote.color} fill />}
        </Moves>
      ) : null}
    </>
  );
}

/** The eyebrow over the title, with the +10 XP the step pays when it has not been paid yet. */
function Eyebrow({ label, xp }: { label: string; xp: boolean }) {
  const p = kp();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <T k="tag" size={12} lh={16} w="900" color={isDark() ? '#c9b6ff' : '#5b2fd6'} style={{ letterSpacing: 1, flexShrink: 1 }}>
        {label}
      </T>
      {xp ? (
        <View style={{ marginLeft: 'auto', height: 22, paddingLeft: 3, paddingRight: 8, borderRadius: 11, backgroundColor: p.goldBg, flexDirection: 'row', alignItems: 'center', gap: 2, overflow: 'hidden' }}>
          <GameIcon name="bolt" size={18} />
          <T k="tag" size={11} lh={14} w="900" color={p.goldInk} maxFontSizeMultiplier={1.1}>
            {`+${SETUP_STEP_XP} XP`}
          </T>
          <Shine delay={1200} />
        </View>
      ) : null}
    </View>
  );
}

export interface SetupFrameProps {
  /** The setup step, or a sign-in room (log in, code, reset, restore): its own room and a plain top bar. */
  step: JourneyScreen | AuthRoom;
  /** Ollie's picture for this step. */
  pose: ImageSource | number;
  eyebrow: string;
  /** Show the +10 XP badge (left out once the step has paid). */
  xp?: boolean;
  /** The two title lines: plain, then violet. */
  title: [string, string];
  body?: string;
  /** The card slot this step fills (it pulses until it is). */
  active?: SlotKey;
  /** Live values the card shows before they are saved. */
  card?: { subjects?: string[]; name?: string; caret?: boolean };
  children: ReactNode;
  /** The big button. Left out when the screen has its own (sign-up). */
  cta?: { label: string; offLabel?: string; on: boolean; onPress: () => void };
  /** A line or link under the big button. */
  below?: ReactNode;
  onSkip?: () => void;
  /** Pieces drawn over the room, on the 390 × 250 board. */
  extra?: ReactNode;
  /** Draw this in place of the setup player card (log-in's locked card). */
  hero?: ReactNode;
  /** Shake the card once each time this goes up (a wrong password). */
  shake?: number;
}

/**
 * The frame every setup step shares (canvas "BoshPlus setup flow"): the step's room, the top bar, the player card and
 * Ollie on a scaled board, and the white sheet with the eyebrow, title, the step's content and the Continue button.
 */
export function SetupFrame(props: SetupFrameProps) {
  return (
    <SetupFxProvider>
      <Frame {...props} />
    </SetupFxProvider>
  );
}

function Frame({ step, pose, eyebrow, xp = false, title, body, active, card, children, cta, below, onSkip, extra, hero, shake = 0 }: SetupFrameProps) {
  const fx = useSetupFx();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const room = roomOf(step);
  const p = kp();
  const beat = fx?.beat ?? 0;
  // The room takes about a third of a tall phone, less on a short one; the sheet scrolls under it.
  const heroH = Math.round(Math.max(150, Math.min(BOARD_H, (height - insets.top - 56) * 0.3)));
  // The card must rest on whole pixels or iOS resamples its text and it looks blurry: draw the board at exactly 1x
  // (cropping a few points off its top) unless the phone is really too small for it.
  const fit = Math.min(width / BOARD_W, heroH / BOARD_H);
  const scale = fit >= 0.88 ? 1 : fit;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: room.stage }}>
      <View style={{ paddingTop: insets.top, zIndex: 8 }}>
        {isAuthRoom(step) ? <PlainBar /> : <TopBar step={step} onSkip={onSkip} />}
      </View>

      <View style={{ height: heroH, zIndex: 5, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', width: BOARD_W, height: BOARD_H, left: Math.round((width - BOARD_W * scale) / 2), top: Math.round(heroH - BOARD_H * scale), transform: scale === 1 ? [] : [{ scale }], transformOrigin: 'top left' }}>
          <Moves frames={{ scale: [1, 1.03, 0.98, 1] }} duration={11000} loop ease="inOut" pointerEvents="none" style={{ position: 'absolute', width: 300, height: 300, left: 45, top: -10, borderRadius: 999, backgroundColor: room.deep }} />
          <Moves frames={{ rotate: [0, 360] }} duration={60000} loop ease="linear" pointerEvents="none" style={{ position: 'absolute', width: 240, height: 240, left: 75, top: 20, borderRadius: 999, borderWidth: 2, borderStyle: 'dashed', borderColor: isDark() ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.9)' }} />
          <Moves frames={{ x: [0, -12, 10, -7, 4, 0] }} duration={450} trigger={shake} style={{ position: 'absolute', left: 14, top: 12, zIndex: 3 }}>
            {hero ?? <SetupCard active={active} subjects={card?.subjects} name={card?.name} caret={card?.caret} />}
          </Moves>
          <Ollie pose={pose} />
          {extra}
        </View>
      </View>

      <Moves frames={{ y: [140, 0] }} duration={750} delay={150} style={{ flex: 1, marginTop: -28, zIndex: 6 }}>
        <View style={{ flex: 1, backgroundColor: p.card, borderTopLeftRadius: 32, borderTopRightRadius: 32, boxShadow: '0 -10px 30px rgba(20,20,43,0.07)', overflow: 'hidden' }}>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 22, paddingBottom: 16, gap: 12, width: '100%', maxWidth: 448, alignSelf: 'center' }}>
            <Moves frames={RISE} duration={600} delay={350}>
              <Eyebrow label={eyebrow} xp={xp} />
            </Moves>
            <View accessible accessibilityRole="header" accessibilityLabel={`${title[0]} ${title[1]}`}>
              <Moves frames={RISE} duration={600} delay={400}>
                <T k="h1" size={28} lh={33} style={{ letterSpacing: -0.4 }}>
                  {title[0]}
                </T>
              </Moves>
              <Moves frames={RISE} duration={600} delay={450}>
                <T k="h1" size={28} lh={33} color={isDark() ? '#c9b6ff' : '#5b2fd6'} style={{ letterSpacing: -0.4 }}>
                  {title[1]}
                </T>
              </Moves>
            </View>
            {body ? (
              <Moves frames={RISE} duration={600} delay={500}>
                <T k="b" size={15} lh={21} color={p.sub}>
                  {body}
                </T>
              </Moves>
            ) : null}
            {children}
          </ScrollView>

          {cta ? (
            <View style={{ paddingHorizontal: 22, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 12) + 4, gap: 2, width: '100%', maxWidth: 448, alignSelf: 'center' }}>
              <Moves frames={RISE} duration={600} delay={850}>
                <Moves frames={{ scale: [0.96, 1.04, 0.99, 1] }} duration={500} delay={FX.wake} trigger={cta.on ? beat : 0}>
                  <Btn label={cta.on ? cta.label : (cta.offLabel ?? cta.label)} tone={cta.on ? 'violet' : 'off'} trailingIcon="arrow_forward" disabled={!cta.on} onPress={cta.onPress} under={cta.on ? <Shine /> : undefined} />
                </Moves>
              </Moves>
              {below ? (
                <Moves frames={RISE} duration={600} delay={950}>
                  {below}
                </Moves>
              ) : null}
            </View>
          ) : (
            <View style={{ height: Math.max(insets.bottom, 12) }} />
          )}
        </View>
      </Moves>
    </KeyboardAvoidingView>
  );
}

/** "Change this later in your Profile": the small reassurance line most steps end with. */
export function LaterNote({ children }: { children: string }) {
  const p = kp();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center', paddingTop: 2 }}>
      <Ms name="tune" size={16} color={p.mute} />
      <T k="sm" color={p.sub}>
        {children}
      </T>
    </View>
  );
}

/** Ollie's reply under a choice, typed in word by word. */
export function OllieSays({ text, beat }: { text: string; beat: number }) {
  const p = kp();
  const words = text.split(' ');
  return (
    <Moves key={beat} frames={RISE} duration={450} delay={350} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 10, paddingRight: 12, borderRadius: 16, backgroundColor: p.violetBg }}>
      <Image source={images.tutorAvatar} contentFit="cover" style={{ width: 34, height: 34, borderRadius: 17 }} />
      <View accessible accessibilityLabel={text} accessibilityLiveRegion="polite" style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap' }}>
        {words.map((w, i) => (
          <Moves key={`${beat}-${i}`} frames={{ opacity: [0, 1], y: [6, 0] }} duration={350} delay={550 + i * 70}>
            <T k="sm" w="700" color={p.text}>{`${w} `}</T>
          </Moves>
        ))}
      </View>
    </Moves>
  );
}
