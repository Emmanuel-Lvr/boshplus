import { Image } from 'expo-image';
import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { Easing, FadeIn, interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { images } from '@/assets';
import { EDITOR_BG } from '@/components/code/CodeEditor';
import { LanguageLogo } from '@/components/code/parts';
import { T } from '@/components/kit';
import { useSettingsStore } from '@/store/settings';
import type { Grammar, LanguageId } from '@/studytools/code/languages';
import { languageName, languageNote } from '@/studytools/code/words';

import { CodeLine, codeRows } from './CodeCard';

/** Ollie's computer: a violet case, a dark screen, a slot at the foot for a cartridge and a lamp that says it is on. */
export function Computer({ children, height = 226, on = true }: { children: ReactNode; height?: number; on?: boolean }) {
  return (
    <View style={{ height, borderRadius: 26, backgroundColor: '#7c4dff', marginBottom: 5, boxShadow: '0 5px 0 0 #5a2fd6' }}>
      <View style={{ position: 'absolute', left: 8, right: 8, top: 8, height: height - 50, borderRadius: 20, padding: 4, backgroundColor: '#5a2fd6' }}>
        <View style={{ flex: 1, borderRadius: 16, overflow: 'hidden', backgroundColor: EDITOR_BG }}>{children}</View>
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: 22, bottom: 12, flexDirection: 'row', gap: 5 }}>
        {[0, 1, 2, 3, 4].map((i) => (
          <View key={i} style={{ width: 4, height: 18, borderRadius: 2, backgroundColor: '#5a2fd6' }} />
        ))}
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', right: 21, bottom: 12, width: 19, height: 19, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#5a2fd6' }}>
        <View style={{ width: 13, height: 13, borderRadius: 7, backgroundColor: on ? '#4ade80' : '#ff9db0' }} />
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 3, alignItems: 'center' }}>
        <View style={{ width: 132, height: 11, borderRadius: 6, backgroundColor: '#2c1a78' }} />
      </View>
    </View>
  );
}

/** The screen coming on: a bright line opens into the picture. */
export function ScreenOn({ children, play = true }: { children: ReactNode; play?: boolean }) {
  const calm = useReducedMotion();
  const moving = play && !calm;
  const v = useSharedValue(moving ? 0 : 1);
  useEffect(() => {
    if (moving) v.value = withTiming(1, { duration: 450, easing: Easing.out(Easing.quad) });
  }, [moving, v]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scaleY: Math.min(1, 0.02 + v.value * 2.2) }], backgroundColor: interpolateColor(v.value, [0, 0.45, 1], ['#ffffff', '#5a4bd0', 'rgba(20,20,43,0)']) }));
  return <Animated.View style={[{ flex: 1 }, anim]}>{children}</Animated.View>;
}

/** A program on the computer's screen, its lines arriving one after another. */
export function TypedCode({ code, grammar, max = 6, play = true }: { code: string; grammar: Grammar; max?: number; play?: boolean }) {
  const calm = useReducedMotion();
  // Blank lines say nothing at this size: skip them so more of the program fits.
  const rows = codeRows(code, grammar).filter((r) => r.some((tk) => tk.text.trim() !== '')).slice(0, max);
  return (
    <View accessible={false} style={{ padding: 12 }}>
      {rows.map((row, i) => (
        <Animated.View key={i} entering={calm || !play ? undefined : FadeIn.delay(250 + i * 90).duration(60)}>
          <CodeLine row={row} size={14} height={26} />
        </Animated.View>
      ))}
    </View>
  );
}

/** True once `ms` have gone by (at once when nothing should move). */
export function useAfter(ms: number, play = true): boolean {
  const calm = useReducedMotion();
  const wait = play && !calm;
  const [done, setDone] = useState(!wait);
  useEffect(() => {
    if (!wait) return undefined;
    const id = setTimeout(() => setDone(true), ms);
    return () => clearTimeout(id);
  }, [ms, wait]);
  return done || !wait;
}

/** Ollie at the keyboard, saying one thing. */
export const OllieScreen = ({ text }: { text: string }) => (
  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16 }}>
    <Image source={images.coding} contentFit="contain" style={{ width: 84, height: 112 }} accessible={false} accessibilityIgnoresInvertColors />
    <T size={20} lh={26} w="900" color="#ffffff" maxFontSizeMultiplier={1.15} style={{ flex: 1 }}>
      {text}
    </T>
  </View>
);

/** What the screen shows as a language starts: its logo, its name and what it is good for. */
export function LanguageScreen({ language }: { language: LanguageId }) {
  const lang = useSettingsStore((s) => s.language);
  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 14 }}>
      <View style={{ width: 76, height: 76, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff' }}>
        <LanguageLogo language={language} size={54} />
      </View>
      <View style={{ flexShrink: 1 }}>
        <T size={26} lh={32} w="900" color="#ffffff" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.1}>
          {languageName(language, lang)}
        </T>
        <T size={16} lh={22} w="700" color="#cfcbf5" maxFontSizeMultiplier={1.15}>
          {languageNote(language, lang)}
        </T>
      </View>
    </View>
  );
}
