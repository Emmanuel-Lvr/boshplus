import { Circle, HStack, Image, Link, ProgressView, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  aspectRatio,
  background,
  blur,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  kerning,
  lineLimit,
  minimumScaleFactor,
  multilineTextAlignment,
  offset,
  padding,
  progressViewStyle,
  resizable,
  shapes,
  tint,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { OllieWidgetProps } from './snapshot';

/**
 * Professor Ollie's home-screen widget family: small (the streak), medium (the daily card) and large (the exam dashboard). iOS
 * (WidgetKit) draws it from the props the app sends (see `sync.ts`). The widget as a whole opens `props.url`; on the medium and
 * large widgets the streak, the week, Ollie and the mission are also their own tap targets (iOS only allows one tap target on the
 * small widget).
 *
 * The code inside the `'widget'` function runs in a separate, tiny runtime: it cannot use hooks, state, anything declared outside
 * the function, or any component but `@expo/ui/swift-ui`. So every colour is written inside it (the same values as `tokens.ts`,
 * which a test keeps in step), and every sentence it shows arrives ready-made in the props.
 *
 * The function is lower-case on purpose: the React Compiler treats a capitalised function that returns JSX as a component and
 * leaves it un-stringified, which the native side cannot read.
 */
const ollieWidget = (props: OllieWidgetProps, environment: WidgetEnvironment) => {
  'widget';

  const dark = environment.colorScheme === 'dark';
  const C = { navy: '#071B72', royal: '#164BFF', electric: '#2478FF', purple: '#6418D8', orange: '#FF941F', gold: '#FFD23F', white: '#FFFFFF', lavender: '#EAEAFF', deepPurple: '#3A0F8F' };
  const panel = '#FFFFFF24';
  const quiet = '#FFFFFF38';
  const soft = '#FFFFFFD9';
  const family = environment.widgetFamily;
  const small = family === 'systemSmall';
  const large = family === 'systemLarge';
  const peeking = props.pose === 'peeking';

  // The card's background: navy to royal on the small card (it is the hero), royal to purple in light mode and navy to deep purple in dark mode on the others.
  const gradient = (colors: string[]) => ({ type: 'linearGradient' as const, colors, startPoint: { x: 0, y: 0 }, endPoint: { x: 1, y: 1 } });
  const cardFill = small ? gradient([C.navy, C.royal]) : dark ? gradient([C.navy, C.deepPurple]) : gradient([C.royal, C.purple]);
  const flameFill = { type: 'linearGradient' as const, colors: [C.gold, C.orange], startPoint: { x: 0.5, y: 0 }, endPoint: { x: 0.5, y: 1 } };
  const root = [frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' }), containerBackground(cardFill, 'widget'), widgetURL(props.url)];

  const flame = (size: number, faded?: boolean) => (
    <Image systemName="flame.fill" size={size} modifiers={[foregroundStyle(faded ? quiet : flameFill), accessibilityLabel('Streak flame')]} />
  );

  // A warm glow behind Ollie.
  const glow = (size: number) => (
    <Circle
      modifiers={[
        frame({ width: size, height: size }),
        foregroundStyle({ type: 'radialGradient', colors: ['#FFD23F73', '#FF941F26', '#FF941F00'], center: { x: 0.5, y: 0.5 }, startRadius: 0, endRadius: size / 2 }),
        blur(6),
      ]}
    />
  );

  // Ollie, the whole mascot: the pose that suits the student's real state.
  const ollie = (size: number) =>
    props.image ? (
      <Image uiImage={props.image} modifiers={[resizable(), aspectRatio({ contentMode: 'fit' }), frame({ width: size, height: size }), accessibilityLabel('Professor Ollie')]} />
    ) : (
      <Text modifiers={[font({ size: size * 0.6 }), frame({ width: size, height: size })]}>🦉</Text>
    );

  // One day of the week: a golden check for a day studied, an orange ring for today, a faint disc for a day still to come, fainter for a day missed.
  const chip = (day: OllieWidgetProps['week'][number], size: number) => {
    const inner = day.today && !day.done ? size - 6 : size;
    const mark = day.done ? (
      <Image systemName="checkmark" size={size * 0.46} modifiers={[foregroundStyle(C.navy)]} />
    ) : (
      <Text modifiers={[font({ size: size * 0.4, weight: 'heavy', design: 'rounded' }), foregroundStyle(day.future ? soft : day.today ? C.white : '#FFFFFF8C')]}>{day.d}</Text>
    );
    return (
      <ZStack modifiers={[frame({ width: size, height: size }), accessibilityLabel(day.label)]}>
        {day.today ? <Circle modifiers={[frame({ width: size, height: size }), foregroundStyle(C.orange)]} /> : null}
        <Circle modifiers={[frame({ width: inner, height: inner }), foregroundStyle(day.done ? C.gold : day.today ? '#071B72E6' : day.future ? quiet : '#FFFFFF1F')]} />
        {mark}
      </ZStack>
    );
  };
  const weekRow = (size: number, gap: number, letters: boolean) => (
    <HStack spacing={gap}>
      {props.week.map((day, i) => (
        <VStack key={i} spacing={3}>
          {chip(day, size)}
          {letters ? <Text modifiers={[font({ size: 9, weight: 'bold', design: 'rounded' }), foregroundStyle(day.today ? C.gold : soft)]}>{day.d}</Text> : null}
        </VStack>
      ))}
    </HStack>
  );

  // The streak: flame, number and word. The number is the app's own live streak, never a stand-in.
  const streakLine = (numberSize: number, flameSize: number, wordSize: number, upper?: boolean) => (
    <HStack spacing={6} alignment="lastTextBaseline" modifiers={[accessibilityLabel(`${props.streak} ${props.streakWord} streak`)]}>
      {flame(flameSize)}
      <Text modifiers={[font({ size: numberSize, weight: 'heavy', design: 'rounded' }), foregroundStyle(C.white), lineLimit(1), minimumScaleFactor(0.6)]}>{String(props.streak)}</Text>
      <Text modifiers={[font({ size: wordSize, weight: 'bold', design: 'rounded' }), foregroundStyle(upper ? C.gold : soft), lineLimit(1)]}>{upper ? props.streakWord.toUpperCase() : props.streakWord}</Text>
    </HStack>
  );

  const label = (words: string) => (
    <Text modifiers={[font({ size: 10, weight: 'heavy', design: 'rounded' }), foregroundStyle(C.gold), kerning(0.6), lineLimit(1)]}>{words}</Text>
  );

  // ---------------------------------------------------------------- small: the streak reminder
  if (small) {
    return (
      <ZStack alignment="bottomTrailing" modifiers={root}>
        {peeking ? (
          <Image uiImage={props.image} modifiers={[resizable(), aspectRatio({ contentMode: 'fit' }), frame({ width: 112, height: 112 }), offset({ x: 22, y: 26 })]} />
        ) : (
          <ZStack alignment="bottomTrailing" modifiers={[offset({ x: 8, y: 8 })]}>
            {glow(124)}
            {ollie(96)}
          </ZStack>
        )}
        <VStack alignment="leading" spacing={0} modifiers={[padding({ top: 14, leading: 14, bottom: 14, trailing: 6 }), frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
          {props.hasStreak ? (
            <VStack alignment="leading" spacing={0}>
              <HStack spacing={4}>
                {flame(20)}
                {label('STREAK')}
              </HStack>
              <HStack spacing={4} alignment="lastTextBaseline" modifiers={[accessibilityLabel(`${props.streak} ${props.streakWord} streak`)]}>
                <Text modifiers={[font({ size: 46, weight: 'heavy', design: 'rounded' }), foregroundStyle(C.white), lineLimit(1), minimumScaleFactor(0.55)]}>{String(props.streak)}</Text>
                <Text modifiers={[font({ size: 14, weight: 'bold', design: 'rounded' }), foregroundStyle(soft), lineLimit(1)]}>{props.streakWord}</Text>
              </HStack>
            </VStack>
          ) : (
            flame(34, !peeking)
          )}
          <Spacer />
          <Text modifiers={[font({ size: props.hasStreak ? 13 : 16, weight: 'heavy', design: 'rounded' }), foregroundStyle(C.white), lineLimit(3), minimumScaleFactor(0.8), multilineTextAlignment('leading'), frame({ maxWidth: 90, alignment: 'leading' })]}>
            {props.smallPhrase}
          </Text>
        </VStack>
      </ZStack>
    );
  }

  // ---------------------------------------------------------------- medium: the daily motivation card
  if (!large) {
    return (
      <ZStack alignment="bottomTrailing" modifiers={root}>
        {peeking ? (
          <Image uiImage={props.image} modifiers={[resizable(), aspectRatio({ contentMode: 'fit' }), frame({ width: 124, height: 124 }), offset({ x: 24, y: 30 })]} />
        ) : (
          <ZStack alignment="bottomTrailing" modifiers={[offset({ x: 10, y: 6 })]}>
            {glow(150)}
            <Link destination={props.tutorUrl}>{ollie(112)}</Link>
          </ZStack>
        )}
        <VStack alignment="leading" spacing={7} modifiers={[padding({ top: 14, leading: 16, bottom: 14, trailing: 6 }), frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
          {props.hasStreak ? <Link destination={props.streakUrl}>{streakLine(34, 26, 14)}</Link> : null}
          <Text modifiers={[font({ size: props.hasStreak ? 15 : 19, weight: 'heavy', design: 'rounded' }), foregroundStyle(C.white), lineLimit(2), minimumScaleFactor(0.8), multilineTextAlignment('leading'), frame({ maxWidth: peeking ? 190 : 10000, alignment: 'leading' })]}>
            {props.headline}
          </Text>
          {props.week.length > 0 ? <Link destination={props.activityUrl}>{weekRow(23, 4, true)}</Link> : null}
          <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(soft), lineLimit(props.week.length > 0 ? 1 : 2), minimumScaleFactor(0.75), multilineTextAlignment('leading'), frame({ maxWidth: peeking ? 190 : 10000, alignment: 'leading' })]}>
            {props.message}
          </Text>
        </VStack>
      </ZStack>
    );
  }

  // ---------------------------------------------------------------- large: the exam motivation dashboard
  const mission = props.mission;
  const studied = props.week.filter((d) => d.done).length;
  const card = (children: React.ReactElement) => (
    <VStack alignment="leading" spacing={5} modifiers={[padding({ horizontal: 12, vertical: 9 }), frame({ maxWidth: 10000, alignment: 'leading' }), background(panel, shapes.roundedRectangle({ cornerRadius: 16 }))]}>
      {children}
    </VStack>
  );
  return (
    <ZStack alignment="topLeading" modifiers={root}>
      <VStack alignment="leading" spacing={8} modifiers={[padding({ top: 14, horizontal: 16, bottom: 14 }), frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
        <HStack spacing={6}>
          {props.logo ? <Image uiImage={props.logo} modifiers={[resizable(), aspectRatio({ contentMode: 'fit' }), frame({ width: 24, height: 24 }), accessibilityLabel('BoshPlus')]} /> : null}
          <Text modifiers={[font({ size: 15, weight: 'heavy', design: 'rounded' }), foregroundStyle(C.white)]}>BoshPlus</Text>
          <Spacer />
          {props.level ? (
            <Text modifiers={[font({ size: 11, weight: 'heavy', design: 'rounded' }), foregroundStyle(C.white), padding({ horizontal: 10, vertical: 4 }), background(panel, shapes.capsule())]}>{`Level ${props.level}`}</Text>
          ) : null}
        </HStack>
        <HStack alignment="bottom" spacing={4}>
          <VStack alignment="leading" spacing={4}>
            {props.hasStreak ? <Link destination={props.streakUrl}>{streakLine(58, 38, 16, true)}</Link> : null}
            <Text modifiers={[font({ size: 18, weight: 'heavy', design: 'rounded' }), foregroundStyle(C.white), lineLimit(2), minimumScaleFactor(0.8), multilineTextAlignment('leading')]}>{props.headline}</Text>
          </VStack>
          <Spacer />
          <ZStack alignment="center">
            {glow(150)}
            <Link destination={props.tutorUrl}>{peeking ? <Image uiImage={props.image} modifiers={[resizable(), aspectRatio({ contentMode: 'fit' }), frame({ width: 120, height: 120 })]} /> : ollie(126)}</Link>
          </ZStack>
        </HStack>
        {props.week.length > 0
          ? card(
              <Link destination={props.activityUrl}>
                <VStack alignment="leading" spacing={6}>
                  <HStack>
                    {label('THIS WEEK')}
                    <Spacer />
                    <Text modifiers={[font({ size: 11, weight: 'bold', design: 'rounded' }), foregroundStyle(soft)]}>{`${studied} of 7 days studied`}</Text>
                  </HStack>
                  <HStack spacing={0}>
                    {props.week.map((day, i) => (
                      <HStack key={i} spacing={0}>
                        {i > 0 ? <Spacer /> : null}
                        <VStack spacing={3}>
                          {chip(day, 32)}
                          <Text modifiers={[font({ size: 10, weight: 'bold', design: 'rounded' }), foregroundStyle(day.today ? C.gold : soft)]}>{day.d}</Text>
                        </VStack>
                      </HStack>
                    ))}
                  </HStack>
                </VStack>
              </Link>,
            )
          : null}
        {mission
          ? card(
              <Link destination={props.url}>
                <VStack alignment="leading" spacing={5}>
                  <HStack>
                    {label('TODAY’S MISSION')}
                    <Spacer />
                    {props.xpToday ? <Text modifiers={[font({ size: 11, weight: 'heavy', design: 'rounded' }), foregroundStyle(C.gold)]}>{`+${props.xpToday} XP`}</Text> : null}
                  </HStack>
                  <Text modifiers={[font({ size: 14, weight: 'heavy', design: 'rounded' }), foregroundStyle(C.white), lineLimit(1), minimumScaleFactor(0.8)]}>{mission.title}</Text>
                  <ProgressView value={mission.fraction} modifiers={[progressViewStyle('linear'), tint(C.gold), accessibilityLabel(mission.status)]} />
                  <Text modifiers={[font({ size: 11, weight: 'bold', design: 'rounded' }), foregroundStyle(soft), lineLimit(1)]}>{mission.status}</Text>
                </VStack>
              </Link>,
            )
          : null}
        <Spacer />
        <HStack spacing={8} modifiers={[padding({ horizontal: 12, vertical: 9 }), frame({ maxWidth: 10000, alignment: 'leading' }), background(panel, shapes.roundedRectangle({ cornerRadius: 16 }))]}>
          <Text modifiers={[font({ size: 14 })]}>✨</Text>
          <Text modifiers={[font({ size: 12, weight: 'semibold', design: 'rounded' }), foregroundStyle(C.white), lineLimit(2), minimumScaleFactor(0.8), multilineTextAlignment('leading')]}>{props.footer}</Text>
        </HStack>
      </VStack>
    </ZStack>
  );
};

/** The one widget; `app.json` lists it under the `expo-widgets` plugin with the same name. */
export default createWidget<OllieWidgetProps>('OllieWidget', ollieWidget);
