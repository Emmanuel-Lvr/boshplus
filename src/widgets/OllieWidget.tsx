import { Circle, Gauge, HStack, Image, Rectangle, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  aspectRatio,
  background,
  border,
  containerBackground,
  cornerRadius,
  font,
  foregroundStyle,
  frame,
  gaugeStyle,
  lineLimit,
  minimumScaleFactor,
  multilineTextAlignment,
  padding,
  resizable,
  shadow,
  shapes,
  tint,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { OllieWidgetProps } from './snapshot';

/**
 * Professor Ollie's home-screen widget, small and medium, drawn to the Stitch screen "BoshPlus Professor Ollie Home-Screen
 * Widgets Preview". iOS (WidgetKit) draws it from the props the app sends (see `sync.ts`); tapping it opens the app at `props.url`.
 *
 * The code inside the `'widget'` function runs in a separate, tiny runtime: it cannot use hooks, state, anything declared outside
 * the function, or any component but `@expo/ui/swift-ui`. So every colour is written inside it, and every sentence it shows
 * arrives ready-made in the props.
 *
 * The function is lower-case on purpose: the React Compiler treats a capitalised function that returns JSX as a component and
 * leaves it un-stringified, which the native side cannot read.
 */
const ollieWidget = (props: OllieWidgetProps, environment: WidgetEnvironment) => {
  'widget';

  const dark = environment.colorScheme === 'dark';
  // One tint per mood: the card's fill and edge, the accent (button, label) and the darker lip under the button.
  const tones = {
    lavender: { acc: '#3D5AFE', lip: '#2940D3', bg: '#FCF8FF', line: '#E0E3F5', dBg: '#191A33', dLine: '#2E3262' },
    green: { acc: '#1F9D55', lip: '#147A3F', bg: '#F6FFF8', line: '#C6F6D5', dBg: '#10261A', dLine: '#1E5236' },
    orange: { acc: '#FF8F1F', lip: '#D66E08', bg: '#FFF9F5', line: '#FFD8B2', dBg: '#2A1A10', dLine: '#5A3A1E' },
    neutral: { acc: '#7C4DFF', lip: '#5E35B1', bg: '#F8F9FE', line: '#E0E4F5', dBg: '#1A1B2E', dLine: '#33365F' },
  };
  const t = tones[props.tone] ?? tones.lavender;
  const c = {
    bg: dark ? t.dBg : t.bg,
    line: dark ? t.dLine : t.line,
    card: dark ? '#1E2040' : '#FFFFFF',
    cardLine: dark ? '#33376A' : '#E9EAF7',
    ink: dark ? '#F1F2FF' : '#14142B',
    muted: dark ? '#A9ADCB' : '#6E7191',
    label: dark ? '#B39DFF' : '#7C4DFF',
    accText: dark && props.tone === 'lavender' ? '#8FA0FF' : t.acc,
    chipOff: dark ? '#2E3262' : '#EAE8F7',
    chipOffText: dark ? '#7F84AD' : '#A0A3BD',
    flameBg: dark ? '#3A2A12' : '#FFF4E5',
    flame: '#FF8F1F',
    green: '#1F9D55',
  };
  const small = environment.widgetFamily === 'systemSmall';

  // Ollie, full length: the whole mascot, not a head in a badge.
  const avatar = (size: number) =>
    props.image ? (
      <Image uiImage={props.image} modifiers={[resizable(), aspectRatio({ contentMode: 'fit' }), frame({ width: size, height: size }), accessibilityLabel('Professor Ollie')]} />
    ) : (
      <Text modifiers={[font({ size: size * 0.6 }), frame({ width: size, height: size })]}>🦉</Text>
    );

  // The streak pill: orange flame, green tick, or a quiet grey for a student who has not started.
  const pill = (words: string, size: number) => {
    if (!words) return <Spacer />;
    const solid = props.streakStyle === 'check';
    const quiet = props.streakStyle === 'muted';
    const fg = solid ? '#FFFFFF' : quiet ? c.muted : c.flame;
    const bg = solid ? c.green : quiet ? c.chipOff : c.flameBg;
    return (
      <HStack spacing={3} modifiers={[padding({ horizontal: 8, vertical: 4 }), background(bg, shapes.capsule()), accessibilityLabel(`${props.streak} day streak`)]}>
        <Text modifiers={[font({ size, weight: 'heavy', design: 'rounded' }), foregroundStyle(fg), lineLimit(1)]}>
          {props.streakStyle === 'flame' ? `🔥 ${words}` : words}
        </Text>
      </HStack>
    );
  };

  // The tactile button: a rounded block with a darker lip under it, like the buttons in the app.
  // The goal-complete card's "Bonus Practice" button sits flat: no lip under it.
  const button = (label: string, size: number, vPad: number, flat?: boolean) => (
    <HStack modifiers={[padding({ vertical: vPad, horizontal: 12 }), background(t.acc, shapes.roundedRectangle({ cornerRadius: 12 })), ...(flat ? [] : [shadow({ radius: 0, x: 0, y: 3, color: t.lip })])]}>
      <Spacer />
      <Text modifiers={[font({ size, weight: 'heavy', design: 'rounded' }), foregroundStyle('#FFFFFF'), lineLimit(1), minimumScaleFactor(0.8)]}>{label}</Text>
      <Spacer />
    </HStack>
  );

  // Seven round chips, one per day: green for a day studied, orange (with a halo) for today, grey for the rest.
  const week = (
    <HStack spacing={4}>
      {props.week.map((day, i) => {
        const fill = day.on ? c.green : day.today ? c.flame : c.chipOff;
        const letter = day.on || day.today ? '#FFFFFF' : c.chipOffText;
        return (
          <ZStack key={i} modifiers={[frame({ width: 21, height: 21 })]}>
            {day.today && !day.on ? <Circle modifiers={[frame({ width: 21, height: 21 }), foregroundStyle('#FFE0B2')]} /> : null}
            <Circle modifiers={[frame({ width: day.today && !day.on ? 17 : 19, height: day.today && !day.on ? 17 : 19 }), foregroundStyle(fill)]} />
            <Text modifiers={[font({ size: 9, weight: 'heavy', design: 'rounded' }), foregroundStyle(letter)]}>{day.d}</Text>
          </ZStack>
        );
      })}
    </HStack>
  );

  const rootMods = [frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' }), containerBackground(c.bg, 'widget'), widgetURL(props.url)];
  // A thin bar across the top of the card, like the design's (a blue-to-purple gradient on the quest card, solid green when done).
  const bar =
    props.tone === 'green' ? (
      <Rectangle modifiers={[frame({ maxWidth: 10000, height: 4 }), foregroundStyle(c.green)]} />
    ) : props.tone === 'lavender' ? (
      <Rectangle
        modifiers={[frame({ maxWidth: 10000, height: 4 }), foregroundStyle({ type: 'linearGradient', colors: ['#3D5AFE', '#7C4DFF', '#3D5AFE'], startPoint: { x: 0, y: 0.5 }, endPoint: { x: 1, y: 0.5 } })]}
      />
    ) : (
      <Rectangle modifiers={[frame({ maxWidth: 10000, height: 4 }), foregroundStyle(t.acc)]} />
    );

  if (small) {
    return (
      <ZStack alignment="top" modifiers={rootMods}>
        <VStack alignment="leading" spacing={4} modifiers={[padding({ top: 10, bottom: 12, horizontal: 14 }), frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
          <HStack spacing={6}>
            {avatar(48)}
            <Spacer />
            {pill(props.streakStyle === 'flame' ? `${props.streak}` : props.streakStyle === 'check' ? `✓ ${props.streak}` : props.streakLabel, 11)}
          </HStack>
          <Spacer />
          <Text modifiers={[font({ size: 10, weight: 'heavy', design: 'rounded' }), foregroundStyle(c.accText), lineLimit(2), minimumScaleFactor(0.8), multilineTextAlignment('leading')]}>
            {props.smallEyebrow.toUpperCase()}
          </Text>
          <Text modifiers={[font({ size: 13, weight: 'heavy', design: 'rounded' }), foregroundStyle(c.ink), lineLimit(2), minimumScaleFactor(0.85), multilineTextAlignment('leading')]}>
            {props.smallTitle}
          </Text>
          <Spacer />
          {button(props.smallCta, 12, 7)}
        </VStack>
      </ZStack>
    );
  }

  return (
    <ZStack alignment="top" modifiers={rootMods}>
      <VStack alignment="leading" spacing={6} modifiers={[padding({ top: 10, bottom: 12, horizontal: 14 }), frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
        <HStack spacing={8}>
          {avatar(52)}
          <VStack alignment="leading" spacing={0}>
            <Text modifiers={[font({ size: 11, weight: 'heavy', design: 'rounded' }), foregroundStyle(c.accText), lineLimit(1), minimumScaleFactor(0.8)]}>{props.eyebrow}</Text>
            <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(c.muted), lineLimit(1), minimumScaleFactor(0.85)]}>{props.subtitle}</Text>
          </VStack>
          <Spacer />
          {pill(props.streakLabel, 11)}
        </HStack>
        <HStack
          spacing={8}
          modifiers={[padding({ horizontal: 10, vertical: 7 }), background(c.card, shapes.roundedRectangle({ cornerRadius: 14 })), border({ content: c.cardLine, width: 1 }), cornerRadius(14)]}
        >
          <VStack alignment="leading" spacing={1}>
            <Text modifiers={[font({ size: 9, weight: 'heavy', design: 'rounded' }), foregroundStyle(c.label), lineLimit(1), minimumScaleFactor(0.8)]}>{props.cardLabel}</Text>
            <Text modifiers={[font({ size: 13, weight: 'heavy', design: 'rounded' }), foregroundStyle(c.ink), lineLimit(props.ring === undefined ? 2 : 1), minimumScaleFactor(0.8), multilineTextAlignment('leading')]}>
              {props.cardTitle}
            </Text>
            {props.cardNote ? <Text modifiers={[font({ size: 10, weight: 'semibold' }), foregroundStyle(c.muted), lineLimit(1), minimumScaleFactor(0.85)]}>{props.cardNote}</Text> : null}
          </VStack>
          <Spacer />
          {props.ring !== undefined ? (
            <ZStack modifiers={[frame({ width: 32, height: 32 })]}>
              <Gauge value={props.ring} min={0} max={100} modifiers={[gaugeStyle('circularCapacity'), tint(t.acc), frame({ width: 32, height: 32 })]} />
              <Text modifiers={[font({ size: 10, weight: 'heavy', design: 'rounded' }), foregroundStyle(c.ink)]}>{`${props.ring}%`}</Text>
            </ZStack>
          ) : props.cardEmoji ? (
            <Text modifiers={[font({ size: 26 })]}>{props.cardEmoji}</Text>
          ) : null}
        </HStack>
        <HStack spacing={6}>
          {props.week.length > 0 && !props.statusText ? (
            week
          ) : props.statusText ? (
            <Text modifiers={[font({ size: 11, weight: 'heavy', design: 'rounded' }), foregroundStyle(c.green), lineLimit(1), minimumScaleFactor(0.8)]}>{`● ${props.statusText}`}</Text>
          ) : null}
          <Spacer />
          {button(props.cta, 12, 7, props.mood === 'done')}
        </HStack>
      </VStack>
      {bar}
    </ZStack>
  );
};

/** The one widget; `app.json` lists it under the `expo-widgets` plugin with the same name. */
export default createWidget<OllieWidgetProps>('OllieWidget', ollieWidget);
