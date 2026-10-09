import { Circle, HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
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
  lineLimit,
  minimumScaleFactor,
  multilineTextAlignment,
  padding,
  resizable,
  shapes,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { OllieWidgetProps } from './snapshot';

/**
 * Professor Ollie's home-screen widget, small and medium. It is drawn by iOS (WidgetKit) from the props the app sends it
 * (see `sync.ts`), and tapping it opens the app at `props.url`.
 *
 * The code inside the `'widget'` function runs in a separate, tiny runtime: it cannot use hooks, state, anything declared outside
 * the function, or any component but `@expo/ui/swift-ui`. So every colour is written inside it, and every sentence it shows
 * arrives ready-made in the props.
 */
// Lower-case on purpose: the React Compiler treats a capitalised function that returns JSX as a component and leaves it
// un-stringified, which the native side cannot read.
const ollieWidget = (props: OllieWidgetProps, environment: WidgetEnvironment) => {
  'widget';

  const dark = environment.colorScheme === 'dark';
  const c = dark
    ? { bg: '#14152B', card: '#1E2040', line: '#31356B', ink: '#F1F2FF', muted: '#A9ADCB', blue: '#6F84FF', dotOff: '#31356B' }
    : { bg: '#F5F6FF', card: '#FFFFFF', line: '#DDE1FF', ink: '#14142B', muted: '#5B5F7A', blue: '#3D54F5', dotOff: '#DDE1FF' };
  const flame = '#FF8F1F';
  const small = environment.widgetFamily === 'systemSmall';
  const showStreak = props.mood !== 'signedOut';

  const ollie = (size: number) =>
    props.image ? (
      <Image uiImage={props.image} modifiers={[resizable(), aspectRatio({ contentMode: 'fit' }), frame({ width: size, height: size }), accessibilityLabel('Professor Ollie')]} />
    ) : (
      <Image systemName="graduationcap.fill" size={size * 0.7} color={c.blue} modifiers={[frame({ width: size, height: size })]} />
    );

  const streakPill = showStreak ? (
    <HStack spacing={3} modifiers={[padding({ horizontal: 8, vertical: 4 }), background('#FF8F1F26', shapes.capsule()), accessibilityLabel(`${props.streak} day streak`)]}>
      <Image systemName="flame.fill" size={small ? 14 : 15} color={flame} />
      <Text modifiers={[font({ size: small ? 15 : 16, weight: 'heavy', design: 'rounded' }), foregroundStyle(c.ink)]}>{String(props.streak)}</Text>
    </HStack>
  ) : (
    <Spacer />
  );

  // A row with a spacer on each side, so it always fills the width (a frame with a large maxWidth did not).
  const button = (height: number, size: number) => (
    <HStack modifiers={[frame({ height }), background(c.blue, shapes.capsule())]}>
      <Spacer />
      <Text modifiers={[font({ size, weight: 'heavy', design: 'rounded' }), foregroundStyle('#FFFFFF'), lineLimit(1), minimumScaleFactor(0.8), padding({ horizontal: 12 })]}>
        {props.cta}
      </Text>
      <Spacer />
    </HStack>
  );

  const dots = (
    <HStack spacing={4}>
      {props.week.map((day, i) => (
        <Circle key={i} modifiers={[frame({ width: 9, height: 9 }), foregroundStyle(day.on ? flame : day.today ? c.blue : c.dotOff)]} />
      ))}
    </HStack>
  );

  if (small) {
    return (
      <VStack
        alignment="leading"
        spacing={6}
        modifiers={[padding({ all: 12 }), frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' }), containerBackground(c.bg, 'widget'), widgetURL(props.url)]}
      >
        <HStack spacing={6}>
          {ollie(46)}
          <Spacer />
          {streakPill}
        </HStack>
        <Text modifiers={[font({ size: 13, weight: 'bold', design: 'rounded' }), foregroundStyle(c.ink), lineLimit(3), minimumScaleFactor(0.85), multilineTextAlignment('leading')]}>
          {props.message}
        </Text>
        <Spacer />
        {button(26, 12)}
      </VStack>
    );
  }

  return (
    <VStack
      alignment="leading"
      spacing={6}
      modifiers={[padding({ all: 12 }), frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' }), containerBackground(c.bg, 'widget'), widgetURL(props.url)]}
    >
      <HStack spacing={8}>
        {ollie(36)}
        <VStack alignment="leading" spacing={0}>
          <Text modifiers={[font({ size: 16, weight: 'heavy', design: 'rounded' }), foregroundStyle(c.ink), lineLimit(1)]}>{props.greeting}</Text>
          <Text modifiers={[font({ size: 11, weight: 'medium' }), foregroundStyle(c.muted), lineLimit(1)]}>{props.subtitle}</Text>
        </VStack>
        <Spacer />
        {streakPill}
      </HStack>
      <HStack
        spacing={8}
        modifiers={[padding({ horizontal: 10, vertical: 6 }), background(c.card, shapes.roundedRectangle({ cornerRadius: 12 })), border({ content: c.line, width: 1 }), cornerRadius(12)]}
      >
        <VStack alignment="leading" spacing={1}>
          <Text modifiers={[font({ size: 11, weight: 'heavy', design: 'rounded' }), foregroundStyle(c.blue), lineLimit(1)]}>{props.headline}</Text>
          <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(c.ink), lineLimit(2), minimumScaleFactor(0.85), multilineTextAlignment('leading')]}>{props.message}</Text>
        </VStack>
        <Spacer />
        {showStreak ? (
          <VStack alignment="trailing" spacing={3}>
            {dots}
            <HStack spacing={3}>
              <Image systemName={props.doneToday ? 'checkmark.circle.fill' : 'circle.dotted'} size={10} color={props.doneToday ? '#22C55E' : c.muted} />
              <Text modifiers={[font({ size: 10, weight: 'semibold' }), foregroundStyle(c.muted), lineLimit(1)]}>{props.status}</Text>
            </HStack>
          </VStack>
        ) : null}
      </HStack>
      <Spacer />
      {button(30, 13)}
    </VStack>
  );
};

/** The one widget; `app.json` lists it under the `expo-widgets` plugin with the same name. */
export default createWidget<OllieWidgetProps>('OllieWidget', ollieWidget);
