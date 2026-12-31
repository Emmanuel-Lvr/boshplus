import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Ms, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { useT, type StringKey } from '@/i18n';
import type { CalcKey } from '@/studytools/calculator/engine';
import { isDark } from '@/theme';

import { toolInk } from './ToolKit';

export type KeyTone = 'number' | 'sign' | 'soft' | 'quiet' | 'clear' | 'equals' | 'violet';

export interface KeyDef {
  label: string;
  key: CalcKey;
  tone: KeyTone;
  /** What a screen reader says. */
  say?: StringKey;
  /** Fills `{f}` in what is said. */
  f?: string;
  /** What a long press does (Delete clears everything). */
  long?: CalcKey;
  /** A key that only exists on the 2nd layer: pressing it goes back to the first. */
  second?: boolean;
}

const LIP = 4;

function look(tone: KeyTone): { bg: string; fg: string; lip?: string } {
  const p = kp();
  const s = soft();
  const c = toolInk();
  switch (tone) {
    case 'number':
      return { bg: p.card, fg: p.text, lip: s.lip };
    case 'sign':
      return { bg: isDark() ? '#2d2557' : '#e4dbff', fg: s.ink, lip: isDark() ? '#241d4d' : '#c4b3f5' };
    case 'soft':
      return { bg: isDark() ? '#2d2557' : '#e4dbff', fg: s.ink };
    case 'quiet':
      return { bg: s.track, fg: p.sub };
    case 'clear':
      return { bg: c.noBg, fg: c.no, lip: c.noLip };
    case 'equals':
      return { bg: '#FFC93C', fg: '#3f2f00', lip: '#d9a313' };
    case 'violet':
      return { bg: '#7c4dff', fg: '#ffffff' };
  }
}

export interface KeyProps {
  def: KeyDef;
  height: number;
  size?: number;
  onPress: () => void;
  onLong?: () => void;
  /** A key that switches something on. */
  on?: boolean;
  dim?: boolean;
}

/** One key: it sinks onto its lip when pressed. The digits keep their size: the key is as big as it can be. */
export function Key({ def, height, size = 22, onPress, onLong, on, dim }: KeyProps) {
  const t = useT();
  const { bg, fg, lip } = look(on ? 'violet' : def.tone);
  const say = def.say ? t(def.say, { f: def.f ?? '' }) : def.label;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={say}
      accessibilityHint={onLong ? t('tl.calc.hold') : undefined}
      accessibilityState={on !== undefined ? { selected: on } : undefined}
      onPress={onPress}
      onLongPress={onLong}
      delayLongPress={350}
      hitSlop={3}
      style={{ flex: 1, height: height + LIP }}
    >
      {({ pressed }) => (
        <View
          style={[
            { height, borderRadius: height > 45 ? 15 : 12, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, opacity: dim ? 0.55 : 1 },
            lip ? (pressed ? { transform: [{ translateY: LIP - 1 }] } : { boxShadow: `0 ${LIP - 1}px 0 0 ${lip}` }) : pressed ? { transform: [{ scale: 0.94 }], opacity: 0.8 } : null,
          ]}
        >
          {def.label === '⌫' ? (
            <Ms name="backspace" size={24} color={fg} />
          ) : (
            <T size={size} lh={size + 6} w="900" color={fg} numberOfLines={1} maxFontSizeMultiplier={1.1}>
              {def.label}
            </T>
          )}
        </View>
      )}
    </Pressable>
  );
}

/** A key with a second face: "2nd" turns it over. */
export function TurnKey({ front, back, over, index, onPress, ...rest }: Omit<KeyProps, 'def' | 'onPress'> & { front: KeyDef; back: KeyDef; over: boolean; index: number; onPress: (def: KeyDef) => void }) {
  const calm = useReducedMotion();
  const v = useSharedValue(over ? 1 : 0);
  useEffect(() => {
    v.value = calm ? (over ? 1 : 0) : withDelay(index * 45, withTiming(over ? 1 : 0, { duration: 420, easing: Easing.bezier(0.4, 0, 0.2, 1) }));
  }, [calm, index, over, v]);
  const a = useAnimatedStyle(() => ({ opacity: v.value < 0.5 ? 1 : 0, transform: [{ perspective: 500 }, { rotateX: `${v.value * 180}deg` }] }));
  const b = useAnimatedStyle(() => ({ opacity: v.value < 0.5 ? 0 : 1, transform: [{ perspective: 500 }, { rotateX: `${v.value * 180 - 180}deg` }] }));
  const face = (def: KeyDef, live: boolean, style: object) => (
    <Animated.View pointerEvents={live ? 'auto' : 'none'} accessibilityElementsHidden={!live} importantForAccessibility={live ? 'auto' : 'no-hide-descendants'} style={[{ position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row' }, style]}>
      <Key def={def} {...rest} onPress={() => onPress(def)} />
    </Animated.View>
  );
  return (
    <View style={{ flex: 1, height: rest.height + LIP }}>
      {face(front, !over, a)}
      {face(back, over, b)}
    </View>
  );
}
