import { Image } from 'expo-image';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { images } from '@/assets';
import { SUBJECT_ART } from '@/academic/subject-art';
import { K, T, kp } from '@/components/kit';
import { gamePicture } from '@/components/ui/GameIcon';
import { haptic } from '@/lib/haptics';
import type { LabSubject } from '@/lab/store';

import { APPARATUS_BG } from './Apparatus';
import { LAB_ASPECT, LAB_PICTURES, METER_DIAL, type LabPicture } from './pictures';

export type Tone = 'ok' | 'bad' | 'info';

/** The picture of each lab subject (the app's subject art). */
export const subjectPicture = (s: LabSubject) => SUBJECT_ART[s];

/** Ollie's reaction to what the student did, in his lab coat: cheering, sheepish after a puff of smoke, or explaining. */
const OLLIE: Record<Tone, number> = { ok: images.labCheer, bad: images.labOops, info: images.lab };

/** A row with Ollie and a short title and line: the lab's feedback (the design's coloured note with Ollie). */
export function OllieCard({ tone, title, body, small, style }: { tone: Tone; title: string; body?: string; small?: boolean; style?: StyleProp<ViewStyle> }) {
  const p = kp();
  const bg = tone === 'ok' ? p.mintBg : tone === 'bad' ? p.roseBg : p.violetBg;
  const ink = tone === 'ok' ? p.mintInk : tone === 'bad' ? p.roseInk : p.violetInk;
  return (
    <View accessible accessibilityLiveRegion="polite" accessibilityRole={tone === 'info' ? undefined : 'alert'} accessibilityLabel={`${title}. ${body ?? ''}`} style={[{ flexDirection: 'row', gap: 10, alignItems: 'center', borderRadius: 18, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: bg }, style]}>
      <Image source={OLLIE[tone]} contentFit="contain" style={{ width: small ? 46 : 56, height: small ? 52 : 62 }} accessibilityIgnoresInvertColors />
      <View style={{ flex: 1, gap: 2 }}>
        <T k="b" w="900" color={ink}>
          {title}
        </T>
        {body ? (
          <T k="sm" color={p.sub}>
            {body}
          </T>
        ) : null}
      </View>
    </View>
  );
}

/** A lightbulb tip (the design's violet note). */
export function Tip({ children, bold, style }: { children: ReactNode; bold?: string; style?: StyleProp<ViewStyle> }) {
  const p = kp();
  return (
    <View style={[{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', borderRadius: 18, padding: 12, backgroundColor: p.violetBg }, style]}>
      <Image source={gamePicture('lightbulb')} contentFit="contain" style={{ width: 30, height: 30 }} accessibilityIgnoresInvertColors />
      <T k="sm" color={p.sub} style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>
        {bold ? (
          <T k="sm" w="900" color={p.violetInk} style={{ fontSize: 14, lineHeight: 20 }}>
            {bold}{' '}
          </T>
        ) : null}
        {children}
      </T>
    </View>
  );
}

/** A coloured note with a tick or a cross (results-table feedback). */
export function MarkNote({ ok, bold, children }: { ok: boolean; bold: string; children: ReactNode }) {
  const p = kp();
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', borderRadius: 18, padding: 12, backgroundColor: ok ? p.mintBg : p.roseBg }}>
      <Image source={gamePicture(ok ? 'check_circle' : 'cancel')} contentFit="contain" style={{ width: 28, height: 28 }} accessibilityIgnoresInvertColors />
      <T k="sm" color={p.sub} style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>
        <T k="sm" w="900" color={ok ? p.mintInk : p.roseInk} style={{ fontSize: 14, lineHeight: 20 }}>
          {bold}{' '}
        </T>
        {children}
      </T>
    </View>
  );
}

export type ChoiceState = 'idle' | 'chosen' | 'right' | 'wrong';

/** An answer button: white, then green with a tick when right or pink with a cross when wrong. */
export function Choice({ label, state = 'idle', onPress, disabled, height = 56, size = 17, center, style, accessibilityLabel }: { label: string; state?: ChoiceState; onPress?: () => void; disabled?: boolean; height?: number; size?: number; center?: boolean; style?: StyleProp<ViewStyle>; accessibilityLabel?: string }) {
  const p = kp();
  const right = state === 'right';
  const wrong = state === 'wrong';
  const chosen = state === 'chosen';
  const bg = right ? p.mintBg : wrong ? p.roseBg : chosen ? p.tint : p.card;
  const border = right ? K.mint : wrong ? K.rose : chosen ? K.blue : p.line;
  const lip = right ? K.mintEdge : wrong ? K.roseEdge : chosen ? K.blueEdge : p.line;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${accessibilityLabel ?? label}${right ? ', right' : wrong ? ', not this one' : ''}`}
      accessibilityState={{ disabled: !!disabled, selected: chosen }}
      disabled={disabled}
      onPress={() => {
        haptic.tap();
        onPress?.();
      }}
      style={[{ minHeight: height, flexDirection: 'row', alignItems: 'center', justifyContent: center ? 'center' : 'flex-start', gap: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, borderWidth: chosen || right || wrong ? 2 : 1.5, borderColor: border, backgroundColor: bg, boxShadow: `0 4px 0 0 ${lip}` }, style]}
    >
      <T k="b" w="900" size={size} center={center} style={{ flex: center ? undefined : 1 }}>
        {label}
      </T>
      {right ? <Image source={gamePicture('check_circle')} contentFit="contain" style={{ width: 24, height: 24 }} accessibilityIgnoresInvertColors /> : null}
      {wrong ? <Image source={gamePicture('cancel')} contentFit="contain" style={{ width: 24, height: 24 }} accessibilityIgnoresInvertColors /> : null}
    </Pressable>
  );
}

/** The white panel apparatus is drawn on. */
export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ borderRadius: 22, backgroundColor: APPARATUS_BG, borderWidth: 1.5, borderColor: kp().line, boxShadow: `0 5px 0 0 ${kp().line}`, overflow: 'hidden' }, style]}>{children}</View>;
}

/** A small uppercase label above a group (the design's "ADD A REAGENT"). */
export const Label = ({ children, color }: { children: string; color?: string }) => (
  <T k="tag" w="900" color={color ?? kp().sub} style={{ letterSpacing: 0.9 }}>
    {children}
  </T>
);

/**
 * A lab control key (the design's +1.00 cm³ / +1 drop / Swirl keys). Holding it calls `onRepeat` again and again, like
 * opening the burette tap, until it is let go.
 */
export function LabKey({ label, onPress, onRepeat, primary, disabled, accessibilityHint, style }: { label: string; onPress: () => void; onRepeat?: () => void; primary?: boolean; disabled?: boolean; accessibilityHint?: string; style?: StyleProp<ViewStyle> }) {
  const p = kp();
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const [down, setDown] = useState(false);
  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);
  const bg = disabled ? p.track : primary ? K.blue : p.card;
  const lip = disabled ? p.track : primary ? K.blueEdge : p.line;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      onLongPress={
        onRepeat
          ? () => {
              haptic.tap();
              onRepeat();
              timer.current = setInterval(onRepeat, 80);
            }
          : undefined
      }
      delayLongPress={300}
      onPressIn={() => setDown(true)}
      onPressOut={() => {
        setDown(false);
        stop();
      }}
      style={[{ flex: 1, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, borderWidth: primary || disabled ? 0 : 1.5, borderColor: p.line, boxShadow: down ? 'none' : `0 4px 0 0 ${lip}`, transform: [{ translateY: down ? 4 : 0 }] }, style]}
    >
      <T k="b" w="900" color={disabled ? p.mute : primary ? '#FFFFFF' : p.text}>
        {label}
      </T>
    </Pressable>
  );
}

/** A small pill with a game picture: "Rough: 24.60", "18:20", "120 XP". */
export function PicPill({ picture, label, tone = 'gold', accessibilityLabel }: { picture?: string; label: string; tone?: 'gold' | 'violet' | 'xp'; accessibilityLabel?: string }) {
  const p = kp();
  const bg = tone === 'xp' ? K.gold : tone === 'violet' ? p.violetBg : p.goldBg;
  const fg = tone === 'xp' ? '#3D2E00' : tone === 'violet' ? p.violetInk : p.goldInk;
  return (
    <View accessible accessibilityLabel={accessibilityLabel ?? label} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 34, paddingLeft: picture ? 4 : 12, paddingRight: 12, borderRadius: 999, backgroundColor: bg, boxShadow: tone === 'xp' ? `0 3px 0 0 ${K.goldEdge}` : undefined }}>
      {picture ? <Image source={gamePicture(picture)} contentFit="contain" style={{ width: 24, height: 24 }} accessibilityIgnoresInvertColors /> : null}
      <T k="lbl" w="900" color={fg}>
        {label}
      </T>
    </View>
  );
}

/** Minutes and seconds since `since` (a practical's clock), ticking once a second. */
export function useElapsed(since: number): string {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const s = Math.max(0, Math.floor((now - since) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** A row of the real apparatus for a practical, each picture with its name underneath ("On your bench"). */
export function ApparatusStrip({ items, title = 'On your bench' }: { items: { picture: LabPicture; label: string; dial?: 'A' | 'V' }[]; title?: string }) {
  const p = kp();
  return (
    <View style={{ gap: 6 }}>
      <Label>{title}</Label>
      <View style={{ flexDirection: 'row', gap: 8 }} accessible accessibilityLabel={`${title}: ${items.map((i) => i.label).join(', ')}`}>
        {items.map((i) => (
          <View key={i.label} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
            <View style={{ height: 64, width: '100%', alignItems: 'center', justifyContent: 'center' }}>
              {i.dial ? <MeterPicture letter={i.dial} height={64} /> : <Image source={LAB_PICTURES[i.picture]} contentFit="contain" style={{ height: 64, width: '100%' }} accessibilityIgnoresInvertColors />}
            </View>
            <T k="tag" w="800" color={p.sub} center numberOfLines={2} style={{ textTransform: 'none', fontSize: 11 }}>
              {i.label}
            </T>
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * The meter picture with its letter printed on the blank dial: A for an ammeter, V for a voltmeter. One picture serves both,
 * as in a school lab, where the two look alike apart from the letter.
 */
export function MeterPicture({ letter, height }: { letter: 'A' | 'V'; height: number }) {
  const width = height * LAB_ASPECT.ammeter;
  const dialH = (METER_DIAL.bottom - METER_DIAL.top) * height;
  return (
    <View style={{ width, height }} accessibilityLabel={letter === 'A' ? 'Ammeter' : 'Voltmeter'}>
      <Image source={LAB_PICTURES.ammeter} contentFit="contain" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} accessibilityIgnoresInvertColors />
      <View style={{ position: 'absolute', left: `${54}%`, right: `${(1 - METER_DIAL.right) * 100 + 4}%`, top: `${METER_DIAL.top * 100 + 6}%`, height: dialH * 0.6, alignItems: 'center', justifyContent: 'center' }}>
        <T k="b" w="900" color="#1B1B2F" size={Math.round(dialH * 0.42)} lh={Math.round(dialH * 0.5)} maxFontSizeMultiplier={1} style={{ fontFamily: 'Georgia' }}>
          {letter}
        </T>
      </View>
    </View>
  );
}
