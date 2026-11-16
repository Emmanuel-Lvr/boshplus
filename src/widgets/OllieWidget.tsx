import { AccessoryWidgetBackground, HStack, Image, ProgressView, Rectangle, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  animation,
  Animation,
  aspectRatio,
  background,
  clipped,
  clipShape,
  contentTransition,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  multilineTextAlignment,
  offset,
  opacity,
  padding,
  progressViewStyle,
  resizable,
  shadow,
  shapes,
  symbolEffect,
  widgetAccentedRenderingMode,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { OllieWidgetProps } from './snapshot';

/**
 * Professor Ollie's home-screen widgets: small and medium cards that are each a full picture of Ollie (a scene for the moment of the
 * day: reading in a hammock, surfing a book, waiting at a rainy window...), with the streak, one line from Ollie and the week written
 * over it, plus the lock-screen gadgets. iOS (WidgetKit) draws them from the props the app sends (see `sync.ts`); tapping opens the app at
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

  // ---------------------------------------------------------------- lock-screen gadgets
  // The lock screen draws these in one tinted colour and gives them their own background, so they use no colour of their own: what
  // is done is solid and what is still to do is faded. They are the streak first (the flame and the number), then today's missions.
  const lockMissions = (size: number) => (
    <HStack spacing={3}>
      {props.missions.map((m) => (
        <Rectangle key={m.id} modifiers={[frame({ width: size, height: size }), clipShape('circle'), opacity(m.done ? 1 : 0.3)]} />
      ))}
    </HStack>
  );
  const lockStatus = props.mood === 'done' ? 'Goal done' : props.mood === 'atRisk' ? 'At risk' : props.streakStyle === 'check' ? 'Safe today' : '';

  if (family === 'accessoryCircular') {
    return (
      <ZStack modifiers={[widgetURL(props.url)]}>
        <AccessoryWidgetBackground />
        {props.streak > 0 ? (
          <VStack spacing={0} modifiers={[accessibilityLabel(`${props.streak} day streak, ${props.missionsDone} of ${props.missionsTotal} missions done`)]}>
            <Image systemName="flame.fill" size={13} />
            <Text modifiers={[font({ size: 20, weight: 'heavy', design: 'rounded' }), lineLimit(1), minimumScaleFactor(0.6)]}>{String(props.streak)}</Text>
            {props.missions.length > 0 ? lockMissions(5) : <Text modifiers={[font({ size: 7, weight: 'heavy', design: 'rounded' })]}>{props.streak === 1 ? 'DAY' : 'DAYS'}</Text>}
          </VStack>
        ) : (
          <VStack spacing={1}>
            <Image systemName="flame" size={18} />
            <Text modifiers={[font({ size: 9, weight: 'heavy', design: 'rounded' })]}>START</Text>
          </VStack>
        )}
      </ZStack>
    );
  }
  if (family === 'accessoryRectangular') {
    const title = props.streak > 0 ? `${props.streak}-day streak` : props.missions.length > 0 ? 'Start a streak' : props.accessoryTitle;
    const line = props.mood === 'atRisk' && props.cardNote ? props.cardNote : props.accessoryLine;
    return (
      <VStack alignment="leading" spacing={2} modifiers={[widgetURL(props.url), frame({ maxWidth: 10000, alignment: 'leading' })]}>
        <HStack spacing={4}>
          <Image systemName={props.streak > 0 ? 'flame.fill' : 'graduationcap.fill'} size={12} />
          <Text modifiers={[font({ size: 13, weight: 'heavy', design: 'rounded' }), lineLimit(1), minimumScaleFactor(0.8)]}>{title}</Text>
          <Spacer />
          {lockStatus ? <Text modifiers={[font({ size: 9, weight: 'heavy', design: 'rounded' })]}>{lockStatus.toUpperCase()}</Text> : null}
        </HStack>
        <Text modifiers={[font({ size: 12, weight: 'semibold', design: 'rounded' }), lineLimit(1), minimumScaleFactor(0.75)]}>{line}</Text>
        {props.missionsTotal > 0 ? (
          <ProgressView value={props.missionsDone / props.missionsTotal} modifiers={[progressViewStyle('linear'), accessibilityLabel(`${props.missionsDone} of ${props.missionsTotal} daily missions done`)]} />
        ) : null}
      </VStack>
    );
  }
  if (family === 'accessoryInline') {
    const tail = props.mood === 'done' ? 'goal done' : props.mood === 'atRisk' ? 'save it today' : props.missionsTotal > 0 ? `${props.missionsDone}/${props.missionsTotal} today` : 'start today';
    return (
      <HStack spacing={4} modifiers={[widgetURL(props.url)]}>
        <Image systemName="flame.fill" size={12} />
        <Text modifiers={[lineLimit(1)]}>{props.streak > 0 ? `${props.streak}-day streak · ${tail}` : 'Start your streak'}</Text>
      </HStack>
    );
  }

  // ---------------------------------------------------------------- the home-screen cards
  // The card IS a picture: a scene with Ollie (one per moment of the day), with the streak and Ollie's line written over its calm,
  // deep-coloured side. The colour under each scene matches the picture's empty corner, so the card looks right while the picture
  // loads, and the words stay readable if it never does.
  const base = { done: '#08085C', ready: '#00297F', miss: '#170562', new: '#0F077E', back: '#7B046C', milestone: '#01075E' }[props.scene] ?? '#0F077E';
  const orange = '#FFB547';
  const white = '#FFFFFF';
  const soft = '#E4E6FF';
  // A soft dark glow behind each word, so a busy part of a picture never swallows it.
  const glow = shadow({ radius: 6, color: '#00000099' });
  const small = family === 'systemSmall';
  const picture = small ? props.sceneSmall : props.sceneMedium;
  const rootMods = [frame({ maxWidth: 10000, maxHeight: 10000 }), containerBackground(base, 'widget'), widgetURL(props.url)];
  const scene = picture ? (
    // On the small card the picture sits lower, so the number and the line fall in its empty sky, not on Ollie's cap; the gap it leaves
    // at the top is the colour of that sky, and `sky` below fades the seam away.
    <Image uiImage={picture} modifiers={[resizable(), widgetAccentedRenderingMode('fullColor'), aspectRatio({ contentMode: 'fill' }), frame({ maxWidth: 10000, maxHeight: 10000 }), offset({ x: 0, y: small ? 34 : 0 }), clipped(), accessibilityLabel('Professor Ollie')]} />
  ) : (
    <Rectangle modifiers={[foregroundStyle({ type: 'linearGradient', colors: [base, '#000000'], startPoint: { x: 0, y: 0 }, endPoint: { x: 1, y: 1 } })]} />
  );
  // Solid sky colour over the top fifth of the small card, fading out by two fifths: hides where the lowered picture starts.
  const sky = <Rectangle modifiers={[foregroundStyle({ type: 'linearGradient', colors: [base, base, `${base}00`], startPoint: { x: 0.5, y: 0 }, endPoint: { x: 0.5, y: 0.4 } })]} />;
  const streakOn = props.streak > 0;
  const flame = (size: number) => (
    <Image systemName={streakOn ? 'flame.fill' : 'flame'} size={size} color={orange} modifiers={[glow, streakOn ? symbolEffect({ effect: 'breathe', style: 'pulse' }) : symbolEffect({ effect: 'pulse' })]} />
  );

  if (small) {
    return (
      <ZStack alignment="top" modifiers={rootMods}>
        {scene}
        {picture ? sky : null}
        <VStack spacing={1} modifiers={[padding({ top: 10, horizontal: 10 }), frame({ maxWidth: 10000, alignment: 'top' }), accessibilityLabel(`${props.headline}. ${props.message}`)]}>
          <HStack spacing={4}>
            {flame(22)}
            <Text modifiers={[font({ size: 28, weight: 'heavy', design: 'rounded' }), foregroundStyle(orange), lineLimit(1), minimumScaleFactor(0.5), glow, contentTransition('numericText'), animation(Animation.bouncy(), props.streak)]}>{props.headlineShort}</Text>
          </HStack>
          <Text modifiers={[font({ size: 13, weight: 'bold', design: 'rounded' }), foregroundStyle(white), lineLimit(2), minimumScaleFactor(0.75), multilineTextAlignment('center'), glow]}>{props.message}</Text>
        </VStack>
      </ZStack>
    );
  }

  // The week, Monday to Sunday: a letter over each day and a circle under it. A day studied is an orange circle with a white
  // tick, and days studied in a row join into one orange pill (like a streak you can see); a missed day is a faint circle and
  // today, while it is still open, a faint circle with a white dot.
  const slot = 19;
  const gap = 3;
  const runs: { on: boolean; days: number[] }[] = [];
  props.week.forEach((day, i) => {
    const last = runs[runs.length - 1];
    if (day.on && last && last.on) last.days.push(i);
    else runs.push({ on: day.on, days: [i] });
  });
  const week = (
    <VStack alignment="leading" spacing={3} modifiers={[accessibilityLabel(`${props.week.filter((d) => d.on).length} days studied this week`)]}>
      <HStack spacing={gap}>
        {props.week.map((day, i) => (
          <Text key={i} modifiers={[frame({ width: slot }), font({ size: 10, weight: 'heavy', design: 'rounded' }), foregroundStyle(day.today ? orange : soft), glow]}>{day.d}</Text>
        ))}
      </HStack>
      <HStack spacing={gap}>
        {runs.map((run, r) =>
          run.on ? (
            <HStack key={r} spacing={gap} modifiers={[background('#FF9F1C', shapes.capsule())]}>
              {run.days.map((i) => (
                <ZStack key={i} modifiers={[frame({ width: slot, height: slot })]}>
                  <Image systemName="checkmark" size={10} color={white} />
                </ZStack>
              ))}
            </HStack>
          ) : (
            <ZStack key={r} modifiers={[frame({ width: slot, height: slot })]}>
              <Rectangle modifiers={[frame({ width: slot, height: slot }), foregroundStyle('#FFFFFF33'), clipShape('circle')]} />
              {props.week[run.days[0]].today ? <Rectangle modifiers={[frame({ width: 7, height: 7 }), foregroundStyle('#FFFFFFDD'), clipShape('circle')]} /> : null}
            </ZStack>
          ),
        )}
      </HStack>
    </VStack>
  );

  return (
    <ZStack alignment="leading" modifiers={rootMods}>
      {scene}
      <VStack alignment="leading" spacing={3} modifiers={[padding({ top: 14, bottom: 13, leading: 16 }), frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
        <HStack spacing={5} modifiers={[accessibilityLabel(props.headline)]}>
          {flame(26)}
          <Text modifiers={[font({ size: 30, weight: 'heavy', design: 'rounded' }), foregroundStyle(orange), lineLimit(1), minimumScaleFactor(0.55), glow, contentTransition('numericText'), animation(Animation.bouncy(), props.streak)]}>{props.headline}</Text>
        </HStack>
        <Text modifiers={[frame({ maxWidth: 165, alignment: 'leading' }), font({ size: 14, weight: 'bold', design: 'rounded' }), foregroundStyle(white), lineLimit(2), minimumScaleFactor(0.75), multilineTextAlignment('leading'), glow]}>{props.message}</Text>
        {props.note ? (
          <Text modifiers={[frame({ maxWidth: 165, alignment: 'leading' }), font({ size: 11, weight: 'heavy', design: 'rounded' }), foregroundStyle(orange), lineLimit(1), minimumScaleFactor(0.7), glow]}>{props.note}</Text>
        ) : null}
        <Spacer />
        {props.week.length > 0 ? week : null}
      </VStack>
    </ZStack>
  );
};

/** The one widget; `app.json` lists it under the `expo-widgets` plugin with the same name. */
export default createWidget<OllieWidgetProps>('OllieWidget', ollieWidget);
