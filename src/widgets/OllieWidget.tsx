import { AccessoryWidgetBackground, Gauge, HStack, Image, ProgressView, Rectangle, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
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
  progressViewStyle,
  resizable,
  shadow,
  shapes,
  tint,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { OllieWidgetProps } from './snapshot';

/**
 * Professor Ollie's home-screen widgets, drawn to the user's Stitch board "Professor Ollie Gamified Home-Screen Widgets & Live
 * Activities": small and medium cards in four tints (lavender quest, green victory, orange flame-at-risk, purple fresh start) and
 * the lock-screen gadgets. iOS (WidgetKit) draws them from the props the app sends (see `sync.ts`); tapping opens the app at
 * `props.url`. (The board's Live Activity needs a timed "boss arena" the app does not have, so it is not built.)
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

  const family = environment.widgetFamily;
  const dark = environment.colorScheme === 'dark';

  // ---------------------------------------------------------------- lock-screen gadgets (the system draws their background)
  if (family === 'accessoryCircular') {
    return (
      <ZStack modifiers={[widgetURL(props.url)]}>
        <AccessoryWidgetBackground />
        {props.streak > 0 ? (
          <VStack spacing={0} modifiers={[accessibilityLabel(`${props.streak} day streak`)]}>
            <Image systemName="flame.fill" size={14} />
            <Text modifiers={[font({ size: 17, weight: 'heavy', design: 'rounded' }), lineLimit(1), minimumScaleFactor(0.6)]}>{String(props.streak)}</Text>
            <Text modifiers={[font({ size: 7, weight: 'heavy', design: 'rounded' })]}>{props.streak === 1 ? 'DAY' : 'DAYS'}</Text>
          </VStack>
        ) : (
          <VStack spacing={0}>
            <Image systemName="flame" size={16} />
            <Text modifiers={[font({ size: 8, weight: 'heavy', design: 'rounded' })]}>START</Text>
          </VStack>
        )}
      </ZStack>
    );
  }
  if (family === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={2} modifiers={[widgetURL(props.url), frame({ maxWidth: 10000, alignment: 'leading' })]}>
        <HStack spacing={4}>
          <Image systemName="graduationcap.fill" size={11} />
          <Text modifiers={[font({ size: 11, weight: 'heavy', design: 'rounded' }), lineLimit(1)]}>{props.accessoryTitle}</Text>
        </HStack>
        <Text modifiers={[font({ size: 13, weight: 'heavy', design: 'rounded' }), lineLimit(1), minimumScaleFactor(0.8)]}>{props.accessoryLine}</Text>
        {props.accessoryFraction !== undefined ? <ProgressView value={props.accessoryFraction} modifiers={[progressViewStyle('linear'), accessibilityLabel(props.accessoryLine)]} /> : null}
      </VStack>
    );
  }

  // ---------------------------------------------------------------- the home-screen cards
  // One tint per mood: the card's fill (top to bottom), the accent (button, small labels), the darker lip under the button and the stripe.
  const tones = {
    lavender: { acc: '#183CE6', lip: '#1330B5', top: '#FCF8FF', bottom: '#F1F0FF', text: '#183CE6', label: '#5E25E1', dTop: '#1B1C3A', dBottom: '#14152B', stripe: ['#183CE6', '#7748FA', '#FDC73A'] },
    green: { acc: '#10B981', lip: '#13773F', top: '#F2FDF5', bottom: '#E6F9EC', text: '#047857', label: '#047857', dTop: '#12301F', dBottom: '#0E2217', stripe: ['#10B981', '#FDC73A', '#10B981'] },
    orange: { acc: '#EA580C', lip: '#C45700', top: '#FFF7ED', bottom: '#FFEDD5', text: '#EA580C', label: '#C45700', dTop: '#331C0F', dBottom: '#26150B', stripe: ['#EA580C', '#FDC73A', '#EA580C'] },
    neutral: { acc: '#7E22CE', lip: '#5422B8', top: '#FAF5FF', bottom: '#F3E8FF', text: '#7E22CE', label: '#7E22CE', dTop: '#25173A', dBottom: '#1B1230', stripe: ['#7E22CE', '#7748FA', '#7E22CE'] },
  };
  const t = tones[props.tone] ?? tones.lavender;
  const c = {
    card: dark ? '#1E2040' : '#FFFFFF',
    cardLine: dark ? '#33376A' : '#E2DFFF',
    ink: dark ? '#F1F2FF' : '#191930',
    muted: dark ? '#A9ADCB' : '#757688',
    text: dark && props.tone === 'lavender' ? '#8FA0FF' : t.text,
    label: dark ? '#B39DFF' : t.label,
    chipOff: dark ? '#2E3262' : '#E2DFFF',
    flameBg: dark ? '#3A2A12' : '#FFF4E5',
    flame: dark ? '#FFB05A' : '#C45700',
    green: '#10B981',
    orange: '#FF8F1F',
    gold: '#FDC73A',
    goldInk: '#5A4300',
  };
  const small = family === 'systemSmall';
  const done = props.mood === 'done';

  // Ollie, full length: the whole mascot, not a head in a badge.
  const avatar = (size: number) =>
    props.image ? (
      <Image uiImage={props.image} modifiers={[resizable(), aspectRatio({ contentMode: 'fit' }), frame({ width: size, height: size }), accessibilityLabel('Professor Ollie')]} />
    ) : (
      <Text modifiers={[font({ size: size * 0.6 }), frame({ width: size, height: size })]}>🦉</Text>
    );

  // The streak pill: orange flame, green tick, solid orange RISK, or a quiet grey for a student who has not started.
  const pill = (words: string, size: number) => {
    if (!words) return <Spacer />;
    const style = props.streakStyle;
    const solid = style === 'check' || style === 'risk';
    const fg = solid ? '#FFFFFF' : style === 'muted' ? c.muted : c.flame;
    const bg = style === 'check' ? c.green : style === 'risk' ? '#EA580C' : style === 'muted' ? c.chipOff : c.flameBg;
    return (
      <HStack spacing={3} modifiers={[padding({ horizontal: 8, vertical: 4 }), background(bg, shapes.capsule()), accessibilityLabel(`${props.streak} day streak`)]}>
        <Text modifiers={[font({ size, weight: 'heavy', design: 'rounded' }), foregroundStyle(fg), lineLimit(1), minimumScaleFactor(0.8)]}>{style === 'flame' || style === 'risk' ? `🔥 ${words}` : words}</Text>
      </HStack>
    );
  };

  // The tactile button: a rounded block with a darker lip under it. Victory's amber "Bonus Practice" button sits flat, no lip.
  const button = (label: string, size: number, vPad: number, extra?: { xp?: string; tail?: string; flat?: boolean }) => {
    const fill = extra?.flat ? '#F59E0B' : t.acc;
    return (
      <HStack
        spacing={4}
        modifiers={[padding({ vertical: vPad, horizontal: 8 }), background(fill, shapes.roundedRectangle({ cornerRadius: 14 })), ...(extra?.flat ? [] : [shadow({ radius: 0, x: 0, y: 3, color: t.lip })])]}
      >
        <Spacer />
        <Text modifiers={[font({ size, weight: 'heavy', design: 'rounded' }), foregroundStyle('#FFFFFF'), lineLimit(1), minimumScaleFactor(0.7)]}>{label}</Text>
        {extra?.xp ? <Text modifiers={[font({ size: 9, weight: 'heavy', design: 'rounded' }), foregroundStyle(c.goldInk), padding({ horizontal: 5, vertical: 1.5 }), background(c.gold, shapes.roundedRectangle({ cornerRadius: 5 }))]}>{extra.xp}</Text> : null}
        {extra?.tail ? <Text modifiers={[font({ size: size - 1, weight: 'heavy' }), foregroundStyle('#FFFFFF')]}>{extra.tail}</Text> : null}
        <Spacer />
      </HStack>
    );
  };

  // The week of gem chips: a green gem for a day studied, an orange star (with a halo) for today, a plain tile for the rest.
  const week = (
    <HStack spacing={2}>
      {props.week.map((day, i) => {
        const today = day.today && !day.on;
        return (
          <ZStack key={i} modifiers={[frame({ width: 18, height: 18 }), background(today ? '#FFDF9A' : '#00000000', shapes.roundedRectangle({ cornerRadius: 6 }))]}>
            <ZStack modifiers={[frame({ width: today ? 14 : 18, height: today ? 14 : 18 }), background(day.on ? c.green : today ? c.orange : c.chipOff, shapes.roundedRectangle({ cornerRadius: today ? 4 : 6 }))]}>
              {day.on ? <Text modifiers={[font({ size: 9 })]}>💎</Text> : today ? <Text modifiers={[font({ size: 8 })]}>⭐</Text> : null}
            </ZStack>
          </ZStack>
        );
      })}
    </HStack>
  );

  const cardFill = { type: 'linearGradient' as const, colors: dark ? [t.dTop, t.dBottom] : [t.top, t.bottom], startPoint: { x: 0.5, y: 0 }, endPoint: { x: 0.5, y: 1 } };
  const rootMods = [frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' }), containerBackground(cardFill, 'widget'), widgetURL(props.url)];
  // The stripe across the top of the card: blue to purple to gold on the quest card, green to gold when done.
  const bar = (
    <Rectangle modifiers={[frame({ maxWidth: 10000, height: 6 }), foregroundStyle({ type: 'linearGradient', colors: t.stripe, startPoint: { x: 0, y: 0.5 }, endPoint: { x: 1, y: 0.5 } })]} />
  );

  if (small) {
    return (
      <ZStack alignment="top" modifiers={rootMods}>
        <VStack alignment="leading" spacing={4} modifiers={[padding({ top: 12, bottom: 12, horizontal: 14 }), frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
          <HStack spacing={6}>
            {avatar(46)}
            <Spacer />
            {pill(props.streakStyle === 'flame' ? `${props.streak}` : props.streakStyle === 'check' ? `✓ ${props.streak}` : props.streakStyle === 'risk' ? 'RISK' : props.streakLabel, 11)}
          </HStack>
          <Spacer />
          <Text modifiers={[font({ size: 10, weight: 'heavy', design: 'rounded' }), foregroundStyle(c.text), lineLimit(2), minimumScaleFactor(0.8), multilineTextAlignment('leading')]}>{props.smallEyebrow}</Text>
          <Text modifiers={[font({ size: 12, weight: 'heavy', design: 'rounded' }), foregroundStyle(c.ink), lineLimit(3), minimumScaleFactor(0.8), multilineTextAlignment('leading')]}>{props.smallTitle}</Text>
          <Spacer />
          {button(props.smallCta, 12, 7, { flat: done })}
        </VStack>
        {bar}
      </ZStack>
    );
  }

  return (
    <ZStack alignment="top" modifiers={rootMods}>
      <VStack alignment="leading" spacing={6} modifiers={[padding({ top: 12, bottom: 12, horizontal: 14 }), frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
        <HStack spacing={8}>
          {avatar(50)}
          <VStack alignment="leading" spacing={0}>
            <Text modifiers={[font({ size: 11, weight: 'heavy', design: 'rounded' }), foregroundStyle(c.text), lineLimit(1), minimumScaleFactor(0.8)]}>{props.eyebrow}</Text>
            <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(c.muted), lineLimit(1), minimumScaleFactor(0.8)]}>{props.subtitle}</Text>
          </VStack>
          <Spacer />
          {pill(props.streakLabel, 11)}
        </HStack>
        <HStack
          spacing={8}
          modifiers={[padding({ horizontal: 10, vertical: 7 }), background(c.card, shapes.roundedRectangle({ cornerRadius: 16 })), border({ content: c.cardLine, width: 1.5 }), cornerRadius(16)]}
        >
          <VStack alignment="leading" spacing={1}>
            <Text modifiers={[font({ size: 9, weight: 'heavy', design: 'rounded' }), foregroundStyle(c.label), lineLimit(1), minimumScaleFactor(0.7)]}>{props.cardLabel}</Text>
            <Text modifiers={[font({ size: 13, weight: 'heavy', design: 'rounded' }), foregroundStyle(c.ink), lineLimit(props.ring === undefined ? 2 : 1), minimumScaleFactor(0.75), multilineTextAlignment('leading')]}>{props.cardTitle}</Text>
            {props.cardNote ? <Text modifiers={[font({ size: 10, weight: 'bold' }), foregroundStyle(c.label), lineLimit(1), minimumScaleFactor(0.8)]}>{props.cardNote}</Text> : null}
          </VStack>
          <Spacer />
          {props.ring !== undefined ? (
            <ZStack modifiers={[frame({ width: 40, height: 40 })]}>
              <Gauge value={props.ring} min={0} max={100} modifiers={[gaugeStyle('circularCapacity'), tint(t.acc), frame({ width: 40, height: 40 })]} />
              <VStack spacing={0}>
                <Text modifiers={[font({ size: 10, weight: 'heavy', design: 'rounded' }), foregroundStyle(c.ink)]}>{`${props.ring}%`}</Text>
                <Text modifiers={[font({ size: 6, weight: 'heavy', design: 'rounded' }), foregroundStyle(c.text)]}>COURSE</Text>
              </VStack>
            </ZStack>
          ) : props.cardEmoji ? (
            <Text modifiers={[font({ size: 24 }), frame({ width: 40, height: 40 }), background('#FEF3C7', shapes.roundedRectangle({ cornerRadius: 14 }))]}>{props.cardEmoji}</Text>
          ) : null}
        </HStack>
        <HStack spacing={6}>
          {props.statusText ? (
            <Text modifiers={[font({ size: 10, weight: 'heavy', design: 'rounded' }), foregroundStyle(c.label), lineLimit(1), minimumScaleFactor(0.7)]}>{`● ${props.statusText}`}</Text>
          ) : props.week.length > 0 ? (
            week
          ) : null}
          <Spacer />
          {button(props.cta, 12, 7, { xp: props.ctaXp, tail: props.ctaTail, flat: done })}
        </HStack>
      </VStack>
      {bar}
    </ZStack>
  );
};

/** The one widget; `app.json` lists it under the `expo-widgets` plugin with the same name. */
export default createWidget<OllieWidgetProps>('OllieWidget', ollieWidget);
