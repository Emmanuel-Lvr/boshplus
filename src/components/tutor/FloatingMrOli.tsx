import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeInRight,
  FadeOutRight,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { images } from '@/assets';
import { AnimatedOllie } from '@/components/ollie/AnimatedOllie';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { readNudgeContext } from '@/lib/nudge-context';
import { chooseNudge, type Nudge } from '@/lib/nudges';
import { openTutorWith } from '@/lib/tutor-handoff';
import { nudgeHistory, useOllieStore } from '@/store/ollie';
import { useSettingsStore } from '@/store/settings';
import { colors } from '@/theme';

/** Bottom padding a screen should add so its last content scrolls clear of the floating mascot. */
export const MR_OLI_CLEARANCE = 100;

/** A tip's icon, so its kind reads at a glance (what an emoji at the start of the sentence used to do). */
const NUDGE_ICON: Record<Nudge['id'], string> = {
  welcome: 'waving_hand',
  streak: 'local_fire_department',
  mistakes: 'target',
  lesson: 'menu_book',
};

/** The mascot art is 641 × 768. */
const ASPECT = 641 / 768;

/** The first look for something worth saying, and how often to look again (src/lib/nudges.ts decides whether there is anything, and how often). */
const FIRST_CHECK_MS = 5000;
const CHECK_MS = 60_000;
/** A tip is a sentence to read, so it stays long enough to read it. */
const BUBBLE_VISIBLE_MS = 8000;
const BOUNCE_GAP_MS = [7000, 12000] as const;
const OPEN_DELAY_MS = 150;

const between = ([lo, hi]: readonly [number, number]) => lo + Math.random() * (hi - lo);

/** Mascot height for this screen width: 72 on small phones up to 88 on large ones. */
const mascotHeight = (screenWidth: number) => Math.round(Math.min(88, Math.max(72, screenWidth * 0.2)));

/**
 * Shows a tip beside the mascot when there is something useful to say (a streak at risk, mistakes to fix, the next
 * lesson), never more than a few a day. Tapping it does what it says; the cross closes it for the day. It owns its own
 * state, so the screen never re-renders for it; the mascot only learns whether a tip is up (to explain while it is).
 */
const SpeechBubble = memo(function SpeechBubble({ maxWidth, onNudge, onShowing }: { maxWidth: number; onNudge: (nudge: Nudge) => void; onShowing: (showing: boolean) => void }) {
  const t = useT();
  const [nudge, setNudge] = useState<Nudge | null>(null);
  // The mascot explains while a tip is up, and is still otherwise.
  useEffect(() => onShowing(nudge !== null), [nudge, onShowing]);

  // Only while the screen is in front: the timers stop when another screen covers it.
  useFocusEffect(
    useCallback(() => {
      let timer: ReturnType<typeof setTimeout>;
      const later = () => {
        timer = setTimeout(check, CHECK_MS);
      };
      const check = () => {
        if (!useSettingsStore.getState().ollieTips) return later();
        const now = Date.now();
        const next = chooseNudge(readNudgeContext(), nudgeHistory(now), now);
        if (!next) return later();
        useOllieStore.getState().markShown(next.id, now);
        setNudge(next);
        timer = setTimeout(() => {
          setNudge(null);
          later();
        }, BUBBLE_VISIBLE_MS);
      };
      timer = setTimeout(check, FIRST_CHECK_MS);
      return () => {
        clearTimeout(timer);
        setNudge(null);
      };
    }, []),
  );

  if (!nudge) return null;
  const text = t(nudge.textKey, nudge.vars);
  return (
    <Animated.View entering={FadeInRight.springify().damping(14).stiffness(180)} exiting={FadeOutRight.duration(180)} style={{ marginRight: 6, marginBottom: 22 }}>
      <View
        className="flex-row items-start bg-surface-container-lowest"
        style={{ maxWidth, borderRadius: 16, borderBottomRightRadius: 4, boxShadow: `0 3px 0 0 ${colors['outline-variant']}, 0 8px 16px rgba(24,60,230,0.10)` }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={text}
          accessibilityHint="Opens it with Professor Ollie"
          onPress={() => {
            setNudge(null);
            onNudge(nudge);
          }}
          className="shrink flex-row items-center gap-1.5 py-2 pl-3 pr-1"
        >
          <Icon name={NUDGE_ICON[nudge.id]} size={18} color={colors.primary} />
          <Text variant="label-md" weight="800" numberOfLines={4} className="shrink">
            {text}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('ollie.dismiss')}
          hitSlop={8}
          onPress={() => {
            haptic.select();
            useOllieStore.getState().dismiss(nudge.id, Date.now());
            setNudge(null);
          }}
          className="items-center justify-center rounded-full"
          style={{ width: 24, height: 24, margin: 4 }}
        >
          <Icon name="close" size={14} color={colors.outline} />
        </Pressable>
      </View>
    </Animated.View>
  );
});

/**
 * Professor Ollie, BoshPlus's AI tutor, floating above the tab bar. Hand it to a screen's `overlay` (it positions
 * itself to the right and lets every touch outside the mascot through). It bobs and sways, now and then
 * hops, squishes when pressed, speaks up with a useful tip when it has one, and opens the AI Tutor when tapped.
 */
export const FloatingMrOli = memo(function FloatingMrOli() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const height = mascotHeight(width);
  const mascotWidth = Math.round(height * ASPECT);
  const side = width < 360 ? 8 : 16;

  const bob = useSharedValue(0);
  const sway = useSharedValue(0);
  const hop = useSharedValue(0);
  const press = useSharedValue(1);
  const opening = useRef(false);
  const [talking, setTalking] = useState(false);
  const openTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // The idle loops and the occasional hop run only while this screen is in front.
  useFocusEffect(
    useCallback(() => {
      opening.current = false;
      if (reduceMotion) return;
      bob.value = withRepeat(withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.sin) }), -1, true);
      sway.value = withRepeat(withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.sin) }), -1, true);
      let timer: ReturnType<typeof setTimeout>;
      const bounce = () => {
        hop.value = withSequence(withTiming(1, { duration: 170, easing: Easing.out(Easing.quad) }), withSpring(0, { damping: 6, stiffness: 240, mass: 0.6 }));
        timer = setTimeout(bounce, between(BOUNCE_GAP_MS));
      };
      timer = setTimeout(bounce, between(BOUNCE_GAP_MS));
      return () => {
        clearTimeout(timer);
        cancelAnimation(bob);
        cancelAnimation(sway);
        cancelAnimation(hop);
        bob.value = 0;
        sway.value = 0;
        hop.value = 0;
      };
    }, [reduceMotion, bob, sway, hop]),
  );

  useEffect(() => () => clearTimeout(openTimer.current), []);

  const mascotStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -6 * bob.value - 16 * hop.value },
      { rotate: `${-2 + 4 * sway.value}deg` },
      { scale: press.value * (1 + 0.04 * hop.value) },
    ],
  }));
  // The soft ground shadow shrinks and fades as the mascot rises.
  const shadowStyle = useAnimatedStyle(() => ({
    opacity: 0.22 - 0.1 * bob.value - 0.08 * hop.value,
    transform: [{ scaleX: 1 - 0.18 * bob.value - 0.25 * hop.value }],
  }));

  const open = useCallback(() => {
    if (opening.current) return;
    opening.current = true;
    haptic.tap();
    // A quick squash-and-pop, then the tutor slides up over it.
    press.value = withSequence(withTiming(0.86, { duration: 70 }), withSpring(1.1, { damping: 8, stiffness: 320 }), withSpring(1, { damping: 12 }));
    openTimer.current = setTimeout(() => router.push('/tutor'), OPEN_DELAY_MS);
  }, [press, router]);

  // A tip does what it says: go to a screen, or open the tutor on its topic.
  const onNudge = useCallback(
    (nudge: Nudge) => {
      const { action } = nudge;
      if (action.type === 'route') {
        haptic.tap();
        router.push(action.href as never);
      } else if (action.prompt) {
        haptic.tap();
        openTutorWith(action.prompt);
      } else {
        open();
      }
    },
    [open, router],
  );

  return (
    <View pointerEvents="box-none" style={{ alignItems: 'flex-end', paddingRight: side }}>
      <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        <SpeechBubble maxWidth={Math.min(220, width - side * 2 - mascotWidth - 24)} onNudge={onNudge} onShowing={setTalking} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Professor Ollie, your AI tutor"
          accessibilityHint="Opens the AI tutor"
          hitSlop={8}
          onPressIn={() => {
            press.value = withTiming(0.88, { duration: 90 });
          }}
          onPressOut={() => {
            if (!opening.current) press.value = withSpring(1, { damping: 8, stiffness: 300 });
          }}
          onPress={open}
        >
          <View style={{ width: mascotWidth + 8, height: height + 12, alignItems: 'center', justifyContent: 'flex-end' }}>
            <Animated.View
              pointerEvents="none"
              style={[{ position: 'absolute', bottom: 0, width: mascotWidth * 0.7, height: 8, borderRadius: 8, backgroundColor: colors.primary }, shadowStyle]}
            />
            <Animated.View style={[{ marginBottom: 8 }, mascotStyle]}>
              {talking ? (
                <View style={{ width: mascotWidth, height, alignItems: 'center' }}>
                  <AnimatedOllie move="explaining" height={height} accessibilityLabel="" />
                </View>
              ) : (
                <Image source={images.tutor} contentFit="contain" style={{ width: mascotWidth, height }} accessibilityIgnoresInvertColors />
              )}
              {/* "AI" spark: marks this mascot as the tutor, same badge style as the Home header mascot. */}
              <View
                className="absolute items-center justify-center rounded-full bg-primary-container"
                style={{ top: 2, right: -4, width: 22, height: 22, boxShadow: `0 2px 0 0 ${colors.primary}` }}
              >
                <Icon name="auto_awesome" size={13} color={colors['on-primary']} />
              </View>
            </Animated.View>
          </View>
        </Pressable>
      </View>
    </View>
  );
});
