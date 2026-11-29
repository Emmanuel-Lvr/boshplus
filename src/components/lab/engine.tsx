import { Image } from 'expo-image';
import { Fragment, type ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { images } from '@/assets';
import { K, Ms, T, kp } from '@/components/kit';
import { haptic } from '@/lib/haptics';

import { LAB_PICTURES, type LabPicture } from './pictures';

/* Pieces shared by the five lab engines (canvas "every practical"): the intro card with bold quantities, the reading cards,
   the results table, the lettered answer buttons, Ollie's tip, the status line and the result card. */

/** "Plot **load F** against…": text with **bold** parts. */
export function RichText({ text, size = 15, lh = 22, color }: { text: string; size?: number; lh?: number; color?: string }) {
  const parts = text.split('**');
  return (
    <T k="b" size={size} lh={lh} color={color}>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <T key={i} k="b" w="900" size={size} lh={lh} color={color}>
            {part}
          </T>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </T>
  );
}

/** The white card at the top of each practical, saying what to do. */
export function IntroCard({ text }: { text: string }) {
  const p = kp();
  return (
    <View style={{ backgroundColor: p.card, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14, boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
      <RichText text={text} />
    </View>
  );
}

/** LOAD 3.0 N: one of the reading cards under the picture. */
export function StatCard({ label, value, unit, accent }: { label: string; value: string; unit?: string; accent?: boolean }) {
  const p = kp();
  return (
    <View accessible accessibilityLabel={`${label.toLowerCase()} ${value} ${unit ?? ''}`} style={{ flex: 1, backgroundColor: p.card, borderRadius: 18, padding: 10, gap: 2, boxShadow: `0 4px 0 0 ${p.line}` }}>
      <T k="tag" w="800" color={p.sub} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
        {label}
      </T>
      <T k="b" w="900" size={20} lh={24} color={accent ? p.primary : p.text} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {unit ? `${value} ${unit}` : value}
      </T>
    </View>
  );
}

/** A results table: headings in capitals, numbers right-aligned, the row just taken shaded, rows still to come dashed. */
export function ResultsTable({ heads, rows, current, firstColumnLeft }: { heads: string[]; rows: (string | null)[][]; current?: number; firstColumnLeft?: boolean }) {
  const p = kp();
  return (
    <View style={{ backgroundColor: p.card, borderRadius: 12, paddingVertical: 4, paddingHorizontal: 10, boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
      <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderColor: p.line }}>
        {heads.map((h, i) => (
          <T key={h + i} k="tag" w="800" color={p.sub} style={{ flex: 1, paddingVertical: 7, paddingHorizontal: 4, textAlign: firstColumnLeft && i === 0 ? 'left' : 'right', textTransform: 'none', fontSize: 11 }}>
            {h}
          </T>
        ))}
      </View>
      {rows.map((row, r) => {
        const empty = row.every((c) => c === null);
        return (
          <View key={r} style={{ flexDirection: 'row', borderBottomWidth: r === rows.length - 1 ? 0 : 1, borderColor: p.line, backgroundColor: r === current ? p.tint : 'transparent', borderRadius: 6 }}>
            {row.map((c, i) => (
              <T
                key={i}
                k="b"
                w={i === 0 || i === row.length - 1 ? '800' : '400'}
                size={14}
                lh={18}
                color={empty || c === null ? p.mute : p.text}
                style={{ flex: 1, paddingVertical: 7, paddingHorizontal: 4, textAlign: firstColumnLeft && i === 0 ? 'left' : 'right', fontVariant: ['tabular-nums'] }}
              >
                {c ?? '—'}
              </T>
            ))}
          </View>
        );
      })}
    </View>
  );
}

export type OptionState = 'idle' | 'right' | 'wrong';

/** A lettered answer (A, B, C, D) that turns green with "CORRECT ANSWER" or red with "INCORRECT". */
export function LetterOption({ letter, text, state, wrongTag = 'INCORRECT', onPress }: { letter: string; text: string; state: OptionState; wrongTag?: string; onPress: () => void }) {
  const p = kp();
  const right = state === 'right';
  const wrong = state === 'wrong';
  const box = right ? { bg: p.mintBg, border: K.mint, lip: K.mintEdge } : wrong ? { bg: p.roseBg, border: K.rose, lip: K.roseEdge } : { bg: p.card, border: p.line, lip: p.line };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: state !== 'idle' }}
      accessibilityLabel={`${letter}. ${text}${right ? ', correct answer' : wrong ? ', incorrect' : ''}`}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, borderWidth: 2, borderColor: box.border, backgroundColor: box.bg, boxShadow: `0 4px 0 0 ${box.lip}` }}
    >
      <View style={{ width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: right ? K.mint : wrong ? K.rose : p.tint }}>
        <T k="b" w="900" size={15} color={right || wrong ? '#FFFFFF' : p.primary}>
          {right ? '✓' : wrong ? '✕' : letter}
        </T>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T k="b" w="800" size={15} lh={20}>
          {text}
        </T>
        {state !== 'idle' ? (
          <T k="tag" w="800" color={right ? p.mintInk : p.roseInk}>
            {right ? 'CORRECT ANSWER' : wrongTag}
          </T>
        ) : null}
      </View>
    </Pressable>
  );
}

/** "OLLIE’S TIP": the lab Ollie beside one tip. */
export function OllieTip({ text }: { text: string }) {
  const p = kp();
  return (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12, borderRadius: 16, backgroundColor: p.violetBg }}>
      <Image source={images.lab} contentFit="contain" style={{ width: 56, height: 56 }} accessibilityIgnoresInvertColors />
      <View style={{ flex: 1, gap: 2 }}>
        <T k="tag" w="800" color={p.violetInk}>
          Ollie’s tip
        </T>
        <T k="sm" color={p.text}>
          {text}
        </T>
      </View>
    </View>
  );
}

export type StatusTone = 'plain' | 'mint' | 'rose';

/** The line under the picture saying what is happening now. */
export function StatusLine({ icon, text, tone }: { icon: string; text: string; tone: StatusTone }) {
  const p = kp();
  const look = tone === 'mint' ? { bg: p.mintBg, fg: p.mintInk } : tone === 'rose' ? { bg: p.roseBg, fg: p.roseInk } : { bg: p.tint, fg: p.text };
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: look.bg }}>
      <Ms name={icon} size={22} color={look.fg} />
      <T k="b" w="700" color={look.fg} style={{ flex: 1 }}>
        {text}
      </T>
    </View>
  );
}

/** The green card once a practical's answer is in: a tag with the XP, the answer, and what it means. */
export function ResultCard({ tag, line, note, bad }: { tag: string; line: string; note?: string; bad?: boolean }) {
  const p = kp();
  return (
    <View accessibilityLiveRegion="polite" style={{ gap: 6, padding: 14, borderRadius: 16, backgroundColor: bad ? p.roseBg : p.mintBg, boxShadow: `0 4px 0 0 ${bad ? K.rose : K.mint}` }}>
      <T k="tag" w="800" color={bad ? p.roseInk : p.mintInk}>
        {tag}
      </T>
      <T k="b" w="900" size={17} lh={23} color={bad ? p.roseInk : p.mintInk}>
        {line}
      </T>
      {note ? (
        <T k="sm" color={bad ? p.roseInk : p.mintInk}>
          {note}
        </T>
      ) : null}
    </View>
  );
}

/** A section heading inside an engine screen ("Results Table", "Your Graph"). */
export function EngineHeading({ children, icon, right }: { children: string; icon?: string; right?: ReactNode }) {
  const p = kp();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {icon ? <Ms name={icon} size={22} color={p.primary} /> : null}
      <T k="h3" accessibilityRole="header" style={{ flex: 1 }}>
        {children}
      </T>
      {right}
    </View>
  );
}

export const PICTURE_NAMES: Record<LabPicture, string> = {
  ammeter: 'Ammeter',
  beaker: 'Beaker',
  burette: 'Burette',
  conicalFlask: 'Conical flask',
  dropperBottle: 'Dropper bottle',
  pipette: 'Pipette',
  retortStand: 'Retort stand',
  testTube: 'Test tube',
  testTubeRack: 'Test-tube rack',
  washBottle: 'Wash bottle',
  whiteTile: 'White tile',
  bunsen: 'Bunsen burner',
  cells: 'Cells',
  micrometer: 'Micrometer',
  microscope: 'Microscope',
  pendulum: 'Pendulum',
  resistor: 'Resistor',
  stopwatch: 'Stopwatch',
  thermometer: 'Thermometer',
  tripod: 'Tripod and gauze',
  vernier: 'Vernier calipers',
  waterBath: 'Water bath',
  spring: 'Spring',
  metreRule: 'Metre rule',
  slottedMasses: 'Slotted masses',
  evaporatingBasin: 'Evaporating basin',
  filterFunnel: 'Filter funnel',
  measuringCylinder: 'Measuring cylinder',
  spatulaRod: 'Spatula and rod',
  slide: 'Slide and coverslip',
  flameLoop: 'Flame-test wire',
  deliveryTube: 'Delivery tube',
  splint: 'Wooden splint',
  gasJar: 'Gas jar',
};

/** The equipment for a step or a practical, standing on a lab bench in front of a tiled wall. */
export function BenchScene({ pictures, height = 180, children, accessibilityLabel, style }: { pictures: LabPicture[]; height?: number; children?: ReactNode; accessibilityLabel?: string; style?: StyleProp<ViewStyle> }) {
  const p = kp();
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel ?? `On the bench: ${pictures.map((x) => PICTURE_NAMES[x].toLowerCase()).join(', ')}`}
      style={[{ height, borderRadius: 16, overflow: 'hidden', backgroundColor: '#EEF0F4', boxShadow: `0 4px 0 0 ${p.line}` }, style]}
    >
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 34, backgroundColor: '#3A3E46', borderTopWidth: 1, borderColor: '#8A909C' }} />
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-evenly', paddingHorizontal: 12, paddingBottom: 22, gap: 6 }}>
        {pictures.map((pic, i) => (
          <Image key={`${pic}${i}`} source={LAB_PICTURES[pic]} contentFit="contain" style={{ flex: 1, height: height - 40, maxWidth: 150 }} accessibilityIgnoresInvertColors />
        ))}
      </View>
      {children}
    </View>
  );
}
