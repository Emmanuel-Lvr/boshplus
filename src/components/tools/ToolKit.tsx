import { Image, type ImageSource } from 'expo-image';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { Pressable, ScrollView, View, type ScrollViewInstance, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn, SoftChip } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { wood } from '@/components/library/Booklet';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import { playEvent } from '@/lib/sounds';
import { useSettingsStore } from '@/store/settings';
import { localNumber } from '@/studytools/math/local';
import { useStudyToolsStore } from '@/studytools/store';
import { isDark } from '@/theme';

/**
 * The parts every study tool shares (canvas "BoshPlus Study Tools redesign"): a lilac page with a round way back, the name in a
 * white pill, and the tool itself drawn as a real object on a stage with a wooden shelf.
 */

/** Colours only the tools use, on top of `soft()` and `kp()`. */
export function toolInk() {
  const dark = isDark();
  return {
    ...wood(),
    /** The stage an object stands on. */
    stage: dark ? '#1f1a3d' : '#e8e1ff',
    peg: dark ? '#3d3d63' : '#cfc1fa',
    /** Glass, tubes and thermometers. */
    glass: '#8f7bd8',
    glassFill: dark ? '#26263f' : '#ffffff',
    ok: dark ? '#6ee7b7' : '#0b5a2c',
    okBg: dark ? 'rgba(16,185,129,.18)' : '#dbf6e4',
    okLip: dark ? '#1d4a3a' : '#a3d9b6',
    no: dark ? '#ff9db0' : '#a8123a',
    noBg: dark ? 'rgba(255,77,109,.18)' : '#ffe1e6',
    noLip: dark ? '#5a2436' : '#f0b3bf',
    goldBg: dark ? 'rgba(255,201,60,.16)' : '#fff0c7',
    goldInk: dark ? '#ffd86b' : '#4a3700',
    goldLip: dark ? '#5c4a1a' : '#e3bd57',
  };
}

/** Numbers as the student writes them: a comma in French. */
export function useNum(): (text: string) => string {
  const language = useSettingsStore((s) => s.language);
  return useCallback((text: string) => localNumber(text, language), [language]);
}

/** True for the first visit of the day (and only then), for an entrance that should not get in the way the second time. */
export function useFirstToday(key: string): boolean {
  const today = dayKey();
  const [first] = useState(() => useStudyToolsStore.getState().shown[key] !== today);
  useEffect(() => {
    if (first) useStudyToolsStore.getState().markShown(key, today);
  }, [first, key, today]);
  return first;
}

export interface ToolPageProps {
  title: string;
  children: ReactNode;
  /** One round control on the right. */
  right?: ReactNode;
  /** Takes the title's place (the search box of the tool wall). */
  head?: ReactNode;
  footer?: ReactNode;
  /** Where Back goes when there is nothing behind this page (a link from outside). */
  fallback?: string;
  onBack?: () => void;
  backLabel?: string;
  scrollEnabled?: boolean;
  scrollRef?: Ref<ScrollViewInstance>;
}

/** A tool's page: the way back, its name in a pill, one control, the page and (sometimes) a bar with the main button. */
export function ToolPage({ title, children, right, head, footer, fallback = '/study-tools', onBack, backLabel, scrollEnabled, scrollRef }: ToolPageProps) {
  const router = useRouter();
  const t = useT();
  const s = soft();
  const p = kp();
  const keyboard = useKeyboardHeight();
  const back = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace(fallback as never)));
  return (
    <Screen
      tabBar={false}
      background={s.page}
      scrollEnabled={scrollEnabled}
      scrollRef={scrollRef}
      footer={footer ? <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10, gap: 2, borderTopWidth: 1, borderTopColor: s.lip }}>{footer}</View> : undefined}
      footerBackground={s.page}
      footerShadow="none"
      footerOffset={footer && keyboard > 0 ? keyboard : undefined}
      bottomPad={keyboard > 0 ? keyboard : 28}
      header={
        <Row gap={10} style={{ flex: 1 }}>
          <RoundBtn icon="arrow_back" label={backLabel ?? t('tl.back')} onPress={back} />
          {head ?? (
            <View style={{ flex: 1, alignItems: 'center' }}>
              <View style={{ minHeight: 40, maxWidth: '100%', paddingHorizontal: 16, borderRadius: 20, justifyContent: 'center', backgroundColor: p.card, marginBottom: 3, boxShadow: `0 3px 0 0 ${s.lip}` }}>
                <T size={16} lh={21} w="900" accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.2}>
                  {title}
                </T>
              </View>
            </View>
          )}
          {head && !right ? null : <View style={{ minWidth: 44, alignItems: 'flex-end' }}>{right}</View>}
        </Row>
      }
    >
      <View style={{ paddingHorizontal: 16, paddingTop: 10 }}>{children}</View>
    </Screen>
  );
}

/** Two or three choices side by side, the chosen one violet. */
export function ToolSeg<K extends string>({ items, value, onChange, label }: { items: { key: K; label: string }[]; value: K; onChange: (key: K) => void; label: string }) {
  const p = kp();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 18, backgroundColor: p.card, marginBottom: 4, boxShadow: `0 4px 0 0 ${soft().lip}` }}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable
            key={it.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={it.label}
            onPress={() => {
              if (on) return;
              haptic.select();
              playEvent('segment.change');
              onChange(it.key);
            }}
            style={{ flex: 1, minHeight: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? '#7c4dff' : 'transparent' }}
          >
            <T size={15} lh={20} w="900" center color={on ? '#ffffff' : p.sub} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.15}>
              {it.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** One choice from a row of chips that slides sideways. */
export function ChipRow<K extends string>({ items, value, onChange, label }: { items: { key: K; label: string; art?: ImageSource | number }[]; value: K; onChange: (key: K) => void; label: string }) {
  const ref = useRef<ScrollViewInstance>(null);
  const at = useRef<Record<string, number>>({});
  return (
    <ScrollView
      ref={ref}
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      accessibilityLabel={label}
      style={{ marginHorizontal: -16 }}
      contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
    >
      {items.map((it) => (
        <View
          key={it.key}
          onLayout={(e) => {
            at.current[it.key] = e.nativeEvent.layout.x;
            // The chosen chip is on screen when the page opens, even far down the row.
            if (it.key === value) ref.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - 60), animated: false });
          }}
        >
          <SoftChip label={it.label} art={it.art} on={it.key === value} onPress={() => onChange(it.key)} />
        </View>
      ))}
    </ScrollView>
  );
}

/** The wooden shelf at the foot of a stage. */
export const Shelf = ({ style }: { style?: StyleProp<ViewStyle> }) => {
  const c = toolInk();
  return <View pointerEvents="none" style={[{ height: 12, borderBottomLeftRadius: 6, borderBottomRightRadius: 6, backgroundColor: c.plank, marginBottom: 5, boxShadow: `0 5px 0 0 ${c.edge}` }, style]} />;
};

/** The lilac stage an object stands on, with its shelf. */
export function Stage({ children, height, shelf = true, style }: { children: ReactNode; height?: number; shelf?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = toolInk();
  return (
    <View>
      <View style={[{ height, backgroundColor: c.stage, overflow: 'hidden', borderTopLeftRadius: 22, borderTopRightRadius: 22 }, shelf ? null : { borderBottomLeftRadius: 22, borderBottomRightRadius: 22 }, style]}>{children}</View>
      {shelf ? <Shelf /> : null}
    </View>
  );
}

/** What Ollie says, in a bubble beside him. */
export function OllieSays({ picture, text, children, size = 74, tone }: { picture: ImageSource | number; text?: string; children?: ReactNode; size?: number; tone?: 'plain' | 'ok' | 'no' }) {
  const s = soft();
  const c = toolInk();
  const bg = tone === 'ok' ? c.okBg : tone === 'no' ? c.noBg : kp().card;
  return (
    <Row gap={12} style={{ alignItems: 'flex-end' }}>
      <Image source={picture} contentFit="contain" style={{ width: size, height: size * 1.24 }} accessible={false} accessibilityIgnoresInvertColors />
      <View accessibilityLiveRegion="polite" style={{ flex: 1, minWidth: 0, minHeight: 50, justifyContent: 'center', paddingVertical: 11, paddingHorizontal: 14, borderRadius: 18, borderBottomLeftRadius: 4, backgroundColor: bg, marginBottom: 8, boxShadow: tone && tone !== 'plain' ? undefined : `0 3px 0 0 ${s.lip}` }}>
        {children ?? (
          <T size={15} lh={21} w="800">
            {text}
          </T>
        )}
      </View>
    </Row>
  );
}

/** A white row that goes somewhere: a picture, two lines, an arrow. */
export function LinkRow({ art, picture, title, note, onPress, accessibilityLabel }: { art?: ArtName; picture?: ReactNode; title: string; note?: string; onPress: () => void; accessibilityLabel?: string }) {
  const p = kp();
  const s = soft();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (note ? `${title}${/[.?!]$/.test(title) ? '' : '.'} ${note}` : title)}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={{ marginBottom: 4 }}
    >
      {({ pressed }) => (
        <View style={[{ minHeight: 70, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: p.card }, pressed ? { transform: [{ translateY: 4 }] } : { boxShadow: `0 4px 0 0 ${s.lip}` }]}>
          {picture ?? (art ? <ArtIcon name={art} size={46} /> : null)}
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={16} lh={21} w="900">
              {title}
            </T>
            {note ? (
              <T size={14} lh={19} w="700" color={p.sub}>
                {note}
              </T>
            ) : null}
          </View>
          <Ms name="chevron_right" size={24} color={s.ink} />
        </View>
      )}
    </Pressable>
  );
}

/** A heading with something small on its right. */
export function Head({ title, right, style }: { title: string; right?: string | ReactNode; style?: StyleProp<ViewStyle> }) {
  const p = kp();
  return (
    <Row between gap={10} style={[{ minHeight: 30 }, style]}>
      <T size={19} lh={25} w="900" accessibilityRole="header" style={{ flexShrink: 1 }}>
        {title}
      </T>
      {typeof right === 'string' ? (
        <T size={15} lh={20} w="900" color={p.sub}>
          {right}
        </T>
      ) : (
        right
      )}
    </Row>
  );
}

/** A quiet text button in the middle of the page. */
export function Quiet({ label, onPress, icon, tone = 'ink', disabled }: { label: string; onPress: () => void; icon?: string; tone?: 'ink' | 'no'; disabled?: boolean }) {
  const color = tone === 'no' ? toolInk().no : soft().ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      hitSlop={6}
      style={{ minHeight: 44, flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 }}
    >
      <T size={15} lh={20} w="900" color={color}>
        {label}
      </T>
      {icon ? <Ms name={icon} size={20} color={color} /> : null}
    </Pressable>
  );
}

/** A small number with what it is under it. */
export function Fact({ value, label, tone }: { value: string; label: string; tone?: string }) {
  const p = kp();
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ flex: 1, minWidth: 0, minHeight: 62, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, paddingVertical: 8, borderRadius: 16, backgroundColor: p.card, marginBottom: 3, boxShadow: `0 3px 0 0 ${soft().lip}` }}>
      <T size={18} lh={24} w="900" center numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} color={tone} style={{ alignSelf: 'stretch' }}>
        {value}
      </T>
      <T size={14} lh={18} w="700" center color={p.sub} numberOfLines={2}>
        {label}
      </T>
    </View>
  );
}

/* ------------------------------------------------------------------------------------------------ movement */

/** Falls onto the page like a till receipt and bounces once, each time `at` changes. */
export function Drop({ at, children, style }: { at: unknown; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const calm = useReducedMotion();
  const v = useSharedValue(1);
  useEffect(() => {
    if (calm) return;
    v.value = 0;
    v.value = withTiming(1, { duration: 550, easing: Easing.out(Easing.bounce) });
  }, [at, calm, v]);
  const anim = useAnimatedStyle(() => ({ opacity: Math.min(1, v.value * 3), transform: [{ translateY: (v.value - 1) * 40 }] }));
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

/** Slides in from the right after its turn, the first time it is drawn. */
export function SlideIn({ index = 0, play = true, children, style }: { index?: number; play?: boolean; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const calm = useReducedMotion();
  const on = play && !calm;
  const v = useSharedValue(on ? 0 : 1);
  useEffect(() => {
    if (on) v.value = withSequence(withTiming(0, { duration: 60 + index * 120 }), withTiming(1, { duration: 380, easing: Easing.out(Easing.cubic) }));
  }, [index, on, v]);
  const anim = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ translateX: (1 - v.value) * 36 }] }));
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}
