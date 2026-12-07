import { AccessoryWidgetBackground, HStack, Image, ProgressView, Rectangle, RoundedRectangle, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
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
  kerning,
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
  strokeBorder,
  symbolEffect,
  widgetAccentedRenderingMode,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { OllieWidgetProps } from './snapshot';

/**
 * Professor Ollie's streak widget: small, medium and large home-screen cards that are each a full picture of Ollie (a scene for the
 * moment of the day: reading in a hammock, surfing a book, waiting at a rainy window...), with a pill saying where the streak stands,
 * the streak in big friendly numbers, one line from Ollie and the week as seven day beads. The large card adds today's three missions
 * and one tactile button. Plus the lock-screen gadgets. iOS (WidgetKit) draws them from the props the app sends (see `sync.ts`);
 * tapping opens the app at `props.url`.
 *
 * Type: Lilita One for numbers, titles and buttons, Fredoka for everything else. Both are bundled into the widget extension by
 * plugins/withWidgetFonts.js; if one is ever missing, iOS falls back to the system font.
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
  const LILITA = 'LilitaOne';
  const BOLD = 'Fredoka-Bold';
  const SEMI = 'Fredoka-SemiBold';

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
            <Text modifiers={[font({ family: LILITA, size: 22 }), lineLimit(1), minimumScaleFactor(0.6)]}>{String(props.streak)}</Text>
            {props.missions.length > 0 ? lockMissions(5) : <Text modifiers={[font({ family: BOLD, size: 8 })]}>{props.streak === 1 ? 'DAY' : 'DAYS'}</Text>}
          </VStack>
        ) : (
          <VStack spacing={1}>
            <Image systemName="flame" size={18} />
            <Text modifiers={[font({ family: BOLD, size: 9 })]}>START</Text>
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
          <Text modifiers={[font({ family: LILITA, size: 15 }), lineLimit(1), minimumScaleFactor(0.8)]}>{title}</Text>
          <Spacer />
          {lockStatus ? <Text modifiers={[font({ family: BOLD, size: 9 })]}>{lockStatus.toUpperCase()}</Text> : null}
        </HStack>
        <Text modifiers={[font({ family: SEMI, size: 12 }), lineLimit(1), minimumScaleFactor(0.75)]}>{line}</Text>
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
  const ink = '#14142B';
  // A soft dark glow behind each word, so a busy part of a picture never swallows it.
  const glow = shadow({ radius: 6, color: '#00000099' });
  const small = family === 'systemSmall';
  const large = family === 'systemLarge';
  const picture = small ? props.sceneSmall : props.sceneMedium;
  const rootMods = [frame({ maxWidth: 10000, maxHeight: 10000 }), containerBackground(large ? '#FFFFFF' : base, 'widget'), widgetURL(props.url)];
  const scene = (lowered: number) =>
    picture ? (
      <Image uiImage={picture} modifiers={[resizable(), widgetAccentedRenderingMode('fullColor'), aspectRatio({ contentMode: 'fill' }), frame({ maxWidth: 10000, maxHeight: 10000 }), offset({ x: 0, y: lowered }), clipped(), accessibilityLabel('Professor Ollie')]} />
    ) : (
      <Rectangle modifiers={[foregroundStyle({ type: 'linearGradient', colors: [base, '#000000'], startPoint: { x: 0, y: 0 }, endPoint: { x: 1, y: 1 } })]} />
    );
  const streakOn = props.streak > 0;
  const flame = (size: number) => (
    <Image systemName={streakOn ? 'flame.fill' : 'flame'} size={size} color={orange} modifiers={[glow, streakOn ? symbolEffect({ effect: 'breathe', style: 'pulse' }) : symbolEffect({ effect: 'pulse' })]} />
  );
  // The pill's colours: frosted glass with white words, or a solid game colour with dark words (white on these is too faint).
  const pillFill = { glass: '#FFFFFF2E', green: '#22C55E', orange: '#FF8F1F', yellow: '#FFC93C' }[props.pillTone] ?? '#FFFFFF2E';
  const pillInk = props.pillTone === 'glass' ? white : ink;
  const pill = (
    <HStack spacing={4} modifiers={[padding({ leading: 6, trailing: 9, vertical: 3 }), background(pillFill, shapes.capsule()), accessibilityLabel(props.pill)]}>
      <Image systemName={props.pillIcon} size={11} color={pillInk} />
      <Text modifiers={[font({ family: BOLD, size: 10 }), kerning(0.6), foregroundStyle(pillInk), lineLimit(1)]}>{props.pill}</Text>
    </HStack>
  );
  // The big line: the number with "DAY STREAK" beside it, or, with no streak, the words ("Start a streak", "Welcome back").
  const headline = (size: number) =>
    streakOn ? (
      <HStack spacing={6} modifiers={[accessibilityLabel(props.headline)]}>
        {flame(size * 0.7)}
        <Text modifiers={[font({ family: LILITA, size }), foregroundStyle(orange), lineLimit(1), minimumScaleFactor(0.6), glow, contentTransition('numericText'), animation(Animation.bouncy(), props.streak)]}>{props.headlineShort}</Text>
        <VStack alignment="leading" spacing={0}>
          <Text modifiers={[font({ family: BOLD, size: 10 }), kerning(0.6), foregroundStyle(white), glow]}>DAY</Text>
          <Text modifiers={[font({ family: BOLD, size: 10 }), kerning(0.6), foregroundStyle(white), glow]}>STREAK</Text>
        </VStack>
      </HStack>
    ) : (
      <HStack spacing={6} modifiers={[accessibilityLabel(props.headline)]}>
        {flame(size * 0.55)}
        <Text modifiers={[font({ family: LILITA, size: size * 0.62 }), foregroundStyle(orange), lineLimit(1), minimumScaleFactor(0.6), glow]}>{props.headline}</Text>
      </HStack>
    );
  const message = (lines: number) => (
    <Text modifiers={[frame({ maxWidth: 180, alignment: 'leading' }), font({ family: SEMI, size: 15 }), foregroundStyle(white), lineLimit(lines), minimumScaleFactor(0.75), multilineTextAlignment('leading'), glow]}>{props.message}</Text>
  );
  // The week, Monday to Sunday, as seven beads: an orange bead with a tick for a day studied, a white ring for today while it is still
  // open, a faint filled bead for a day missed and a faint ring for the days still to come.
  const todayAt = props.week.findIndex((d) => d.today);
  const week = (
    <HStack spacing={4} modifiers={[accessibilityLabel(`${props.week.filter((d) => d.on).length} days studied this week`)]}>
      {props.week.map((day, i) =>
        day.on ? (
          <ZStack key={i} modifiers={[frame({ width: 20, height: 20 }), background('#FF9F1C', shapes.circle())]}>
            <Image systemName="checkmark" size={10} color={ink} />
          </ZStack>
        ) : i === todayAt ? (
          <ZStack key={i} modifiers={[frame({ width: 20, height: 20 }), background('#FFFFFF38', shapes.circle()), strokeBorder({ content: white, style: { lineWidth: 2 }, shape: 'circle' })]}>
            <Text modifiers={[font({ family: BOLD, size: 10 }), foregroundStyle(white)]}>{day.d}</Text>
          </ZStack>
        ) : i < todayAt ? (
          <ZStack key={i} modifiers={[frame({ width: 20, height: 20 }), background('#FFFFFF24', shapes.circle())]}>
            <Text modifiers={[font({ family: BOLD, size: 10 }), foregroundStyle('#FFFFFFB3')]}>{day.d}</Text>
          </ZStack>
        ) : (
          <ZStack key={i} modifiers={[frame({ width: 20, height: 20 }), strokeBorder({ content: '#FFFFFF59', style: { lineWidth: 1.5 }, shape: 'circle' })]}>
            <Text modifiers={[font({ family: BOLD, size: 10 }), foregroundStyle('#FFFFFFBF')]}>{day.d}</Text>
          </ZStack>
        ),
      )}
    </HStack>
  );

  if (small) {
    // The picture sits lower, so the number and the line fall in its empty sky, not on Ollie's cap; the gap it leaves at the top is the
    // colour of that sky, and `sky` fades the seam away (solid to a fifth of the way down, clear by two fifths).
    const sky = <Rectangle modifiers={[foregroundStyle({ type: 'linearGradient', colors: [base, base, `${base}00`], startPoint: { x: 0.5, y: 0 }, endPoint: { x: 0.5, y: 0.44 } })]} />;
    const captionInk = { glass: white, green: '#86EFAC', orange: '#FFC58A', yellow: '#FFE08A' }[props.pillTone] ?? white;
    const badgeFill = { glass: '#FFFFFF2E', green: '#22C55E', orange: '#FF8F1F', yellow: '#FFC93C' }[props.pillTone] ?? '#FFFFFF2E';
    return (
      <ZStack alignment="top" modifiers={rootMods}>
        {scene(34)}
        {picture ? sky : null}
        <VStack alignment="leading" spacing={1} modifiers={[padding({ top: 11, leading: 12, trailing: 11 }), frame({ maxWidth: 10000, alignment: 'topLeading' }), accessibilityLabel(`${props.headline}. ${props.caption}`)]}>
          <HStack spacing={3}>
            {flame(24)}
            <Text modifiers={[font({ family: LILITA, size: streakOn ? 36 : 24 }), foregroundStyle(orange), lineLimit(1), minimumScaleFactor(0.5), glow, contentTransition('numericText'), animation(Animation.bouncy(), props.streak)]}>{props.headlineShort}</Text>
            <Spacer />
            {props.badgeIcon ? (
              <ZStack modifiers={[frame({ width: 24, height: 24 }), background(badgeFill, shapes.circle())]}>
                <Image systemName={props.badgeIcon} size={12} color={ink} />
              </ZStack>
            ) : null}
          </HStack>
          <Text modifiers={[font({ family: BOLD, size: 10 }), kerning(0.7), foregroundStyle(captionInk), lineLimit(1), minimumScaleFactor(0.7), glow]}>{props.caption}</Text>
        </VStack>
      </ZStack>
    );
  }

  // The text side of the medium card and of the large card's picture: pill, number, Ollie's line, and the week at the bottom.
  const words = (lines: number) => (
    <VStack alignment="leading" spacing={6} modifiers={[padding({ top: 14, bottom: 12, leading: 16 }), frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
      {pill}
      {headline(42)}
      {message(lines)}
      <Spacer />
      {props.week.length > 0 ? week : null}
    </VStack>
  );

  if (!large) {
    return (
      <ZStack alignment="leading" modifiers={rootMods}>
        {scene(0)}
        {words(2)}
      </ZStack>
    );
  }

  // ---------------------------------------------------------------- the large card
  // The scene on top, then today's missions and one tactile button on a calm white panel. The whole card opens `props.url`, which is
  // where the button leads (sceneFor names the button after it).
  const muted = '#444656';
  const ctaFill = { blue: '#3D5AFE', orange: '#FF8F1F', yellow: '#FFC93C' }[props.largeCtaTone] ?? '#3D5AFE';
  const ctaEdge = { blue: '#2741D9', orange: '#D66C00', yellow: '#DDA312' }[props.largeCtaTone] ?? '#2741D9';
  const ctaInk = props.largeCtaTone === 'blue' ? white : ink;
  const done = props.missionRows.filter((m) => m.done).length;
  return (
    <VStack spacing={0} modifiers={rootMods}>
      <ZStack alignment="leading" modifiers={[frame({ maxWidth: 10000, minHeight: 172, maxHeight: 172 }), background(base), clipped()]}>
        {scene(0)}
        {words(1)}
      </ZStack>
      <VStack alignment="leading" spacing={6} modifiers={[padding({ top: 12, bottom: 14, horizontal: 16 }), frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
        <HStack>
          <Text modifiers={[font({ family: BOLD, size: 11 }), kerning(0.7), foregroundStyle(muted)]}>{"TODAY'S MISSIONS"}</Text>
          <Spacer />
          <Text modifiers={[font({ family: BOLD, size: 11 }), kerning(0.5), foregroundStyle('#183CE6')]}>{`${done} OF ${props.missionRows.length}`}</Text>
        </HStack>
        {props.missionRows.map((m) => (
          <HStack key={m.id} spacing={10} modifiers={[frame({ height: 24 }), accessibilityLabel(`${m.label}: ${m.state.toLowerCase()}`)]}>
            <ZStack modifiers={[frame({ width: 24, height: 24 }), background(m.done ? '#22C55E' : '#DEE0FF', shapes.circle())]}>
              <Image systemName={m.done ? 'checkmark' : m.icon} size={12} color={m.done ? ink : '#183CE6'} />
            </ZStack>
            <Text modifiers={[font({ family: SEMI, size: 14 }), foregroundStyle(m.done ? muted : '#191930'), lineLimit(1), minimumScaleFactor(0.8)]}>{m.label}</Text>
            <Spacer />
            <Text modifiers={[font({ family: BOLD, size: 11 }), kerning(0.4), foregroundStyle(m.done ? '#15803D' : muted)]}>{m.state}</Text>
          </HStack>
        ))}
        <Spacer />
        {/* The tactile button: its face sits on a darker lip, like every BoshPlus button. */}
        <ZStack alignment="top" modifiers={[frame({ maxWidth: 10000, minHeight: 44, maxHeight: 44 })]}>
          <RoundedRectangle cornerRadius={12} modifiers={[foregroundStyle(ctaEdge), frame({ maxWidth: 10000, minHeight: 44, maxHeight: 44 })]} />
          <HStack spacing={6} modifiers={[frame({ maxWidth: 10000, minHeight: 40, maxHeight: 40 }), background(ctaFill, shapes.roundedRectangle({ cornerRadius: 12 }))]}>
            <Text modifiers={[font({ family: LILITA, size: 18 }), foregroundStyle(ctaInk)]}>{props.largeCta}</Text>
            <Image systemName={props.largeCtaIcon} size={15} color={ctaInk} />
          </HStack>
        </ZStack>
      </VStack>
    </VStack>
  );
};

/** The one streak widget; `app.json` lists it under the `expo-widgets` plugin with the same name. */
export default createWidget<OllieWidgetProps>('OllieWidget', ollieWidget);
