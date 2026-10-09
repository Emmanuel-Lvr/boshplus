import { AccessoryWidgetBackground, HStack, Image, ProgressView, Rectangle, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  animation,
  Animation,
  aspectRatio,
  background,
  clipShape,
  contentTransition,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  multilineTextAlignment,
  opacity,
  offset,
  padding,
  progressViewStyle,
  resizable,
  shapes,
  symbolEffect,
  widgetAccentedRenderingMode,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import type { SFSymbol } from 'sf-symbols-typescript';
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
  // One tint per mood: the card's fill (top to bottom), the accent (button, small labels), and the darker lip under the button.
  const tones = {
    lavender: { acc: '#183CE6', lip: '#1330B5', top: '#FCF8FF', bottom: '#F1F0FF', text: '#183CE6', label: '#5E25E1', dTop: '#1B1C3A', dBottom: '#14152B' },
    green: { acc: '#059669', lip: '#046B4C', top: '#F2FDF5', bottom: '#E6F9EC', text: '#047857', label: '#047857', dTop: '#12301F', dBottom: '#0E2217' },
    orange: { acc: '#E04F0A', lip: '#B03F06', top: '#FFF7ED', bottom: '#FFEDD5', text: '#C2410C', label: '#B45309', dTop: '#331C0F', dBottom: '#26150B' },
    neutral: { acc: '#7E22CE', lip: '#5422B8', top: '#FAF5FF', bottom: '#F3E8FF', text: '#7E22CE', label: '#7E22CE', dTop: '#25173A', dBottom: '#1B1230' },
  };
  const t = tones[props.tone] ?? tones.lavender;
  const c = {
    ink: dark ? '#F1F2FF' : '#191930',
    muted: dark ? '#B4B8D6' : '#5F6075',
    text: dark ? (props.tone === 'lavender' ? '#9FAEFF' : props.tone === 'orange' ? '#FF9D5C' : props.tone === 'green' ? '#4ADE9F' : '#C99BFF') : t.text,
    label: dark ? (props.tone === 'orange' ? '#FFB27A' : props.tone === 'green' ? '#6EE7B7' : props.tone === 'neutral' ? '#D8B4FE' : '#C4B5FF') : t.label,
    chipOff: dark ? '#2E3262' : '#DAD6F5',
    chipFuture: dark ? '#23264B' : '#ECE9FB',
    noteBg: dark ? '#FFFFFF1A' : '#FFFFFFCC',
    flameBg: dark ? '#3A2A12' : '#FFEFD9',
    flame: dark ? '#FFB05A' : '#B45309',
    green: '#059669',
    orange: '#FF8F1F',
    gold: '#FDC73A',
    goldInk: '#4A3600',
    amber: '#F5A524',
  };
  const small = family === 'systemSmall';
  const done = props.mood === 'done';

  // Ollie, full length: the whole mascot, big enough to read as a character, on a soft glow of the card's colour. He stays in full
  // colour even when the home screen is tinted.
  const avatar = (width: number, height: number) =>
    props.image ? (
      <ZStack modifiers={[frame({ width, height })]}>
        <Rectangle modifiers={[frame({ width: width * 0.86, height: width * 0.86 }), foregroundStyle(`${t.acc}${dark ? '33' : '22'}`), clipShape('circle')]} />
        <Rectangle modifiers={[frame({ width: width * 0.6, height: width * 0.07 }), foregroundStyle(dark ? '#00000066' : '#1919301F'), clipShape('ellipse'), offset({ x: 0, y: height * 0.46 })]} />
        <Image uiImage={props.image} modifiers={[resizable(), widgetAccentedRenderingMode('fullColor'), aspectRatio({ contentMode: 'fit' }), frame({ width, height }), accessibilityLabel('Professor Ollie')]} />
        {done ? <Image systemName="sparkle" size={width * 0.15} color={c.gold} modifiers={[symbolEffect({ effect: 'pulse' }), offset({ x: width * 0.38, y: -height * 0.34 })]} /> : null}
        {done ? <Image systemName="sparkle" size={width * 0.1} color={c.gold} modifiers={[symbolEffect({ effect: 'pulse' }), offset({ x: -width * 0.4, y: -height * 0.1 })]} /> : null}
      </ZStack>
    ) : (
      <Image systemName="graduationcap.fill" size={width * 0.55} color={c.amber} modifiers={[frame({ width, height })]} />
    );

  // The streak, the hero of the card: a big flame and number in a tinted block (green once today is safe, solid orange when at risk).
  const streakBadge = (size: number, short = false) => {
    if (!props.streakLabel) return <Spacer />;
    const style = props.streakStyle;
    const solid = style === 'check' || style === 'risk';
    const fg = solid ? '#FFFFFF' : style === 'muted' ? c.muted : c.flame;
    const bg = style === 'check' ? c.green : style === 'risk' ? '#E04F0A' : style === 'muted' ? c.chipOff : c.flameBg;
    const caption = short ? props.streakCaptionShort : props.streakCaption;
    return (
      <HStack
        spacing={size * 0.16}
        modifiers={[padding({ horizontal: size * 0.34, vertical: size * 0.13 }), background(bg, shapes.roundedRectangle({ cornerRadius: size * 0.55 })), accessibilityLabel(`${props.streak} day streak`)]}
      >
        <Image systemName={style === 'muted' ? 'flame' : 'flame.fill'} size={size * 0.95} color={solid ? '#FFFFFF' : style === 'muted' ? c.muted : c.orange} modifiers={style === 'risk' ? [symbolEffect({ effect: 'pulse' })] : style === 'flame' ? [symbolEffect({ effect: 'breathe', style: 'pulse' })] : []} />
        <VStack alignment="leading" spacing={-2}>
          <Text modifiers={[font({ size, weight: 'heavy', design: 'rounded' }), foregroundStyle(fg), lineLimit(1), minimumScaleFactor(0.6), contentTransition('numericText'), animation(Animation.bouncy(), props.streak)]}>{String(props.streak)}</Text>
          <Text modifiers={[font({ size: Math.max(7, size * 0.3), weight: 'heavy', design: 'rounded' }), foregroundStyle(fg), lineLimit(1), minimumScaleFactor(0.7)]}>{caption}</Text>
        </VStack>
      </HStack>
    );
  };

  // Today's three missions, each its own little disc with its own icon: a book for the lesson, a bolt for the questions (the disc
  // fills from the bottom as they are answered) and a flame for the streak. A finished one turns into a solid green disc.
  const missionIcons = { lesson: 'book.fill', questions: 'bolt.fill', streak: 'flame.fill' } as const;
  const missionNames = { lesson: 'lesson', questions: 'practice questions', streak: 'streak' } as const;
  const missionRings = (size: number) => (
    <HStack spacing={3} modifiers={[accessibilityLabel(`${props.missionsDone} of ${props.missionsTotal} daily missions done`)]}>
      {props.missions.map((m) =>
        m.done ? (
          <ZStack key={m.id} modifiers={[frame({ width: size, height: size }), background(c.green, shapes.circle()), accessibilityLabel(`${missionNames[m.id]} done`)]}>
            <Image systemName={missionIcons[m.id]} size={size * 0.46} color="#FFFFFF" />
          </ZStack>
        ) : (
          <ZStack key={m.id} modifiers={[frame({ width: size, height: size }), clipShape('circle'), accessibilityLabel(`${missionNames[m.id]} to do`)]}>
            <Rectangle modifiers={[frame({ width: size, height: size }), foregroundStyle(c.chipOff)]} />
            <VStack spacing={0}>
              <Spacer />
              <Rectangle modifiers={[frame({ width: size, height: Math.max(0, size * m.fraction) }), foregroundStyle(`${t.acc}66`), animation(Animation.smooth({ duration: 0.8 }), m.fraction)]} />
            </VStack>
            <Image systemName={missionIcons[m.id]} size={size * 0.44} color={c.muted} />
          </ZStack>
        ),
      )}
    </HStack>
  );

  // The same three missions as tiny dots, for the small widget.
  const missionDots = (
    <HStack spacing={3}>
      {props.missions.map((m) => (
        <Rectangle key={m.id} modifiers={[frame({ width: 8, height: 8 }), foregroundStyle(m.done ? c.green : c.chipOff), clipShape('circle')]} />
      ))}
    </HStack>
  );

  // The tactile button: a rounded block with a darker lip under it. Victory's amber "Bonus Practice" button on the medium card sits
  // flat, with no lip; the others keep it. Amber takes dark text, since white on amber is too faint to read.
  const button = (label: string, size: number, vPad: number, extra?: { xp?: string; icon?: SFSymbol; amber?: boolean; flat?: boolean }) => {
    const fill = extra?.amber ? c.amber : t.acc;
    const ink = extra?.amber ? '#3B2A00' : '#FFFFFF';
    const face = (
      <HStack spacing={4} modifiers={[padding({ vertical: vPad, horizontal: 8 }), background(fill, shapes.roundedRectangle({ cornerRadius: 14 }))]}>
        <Spacer />
        <Text modifiers={[font({ size, weight: 'heavy', design: 'rounded' }), foregroundStyle(ink), lineLimit(1), minimumScaleFactor(0.7)]}>{label}</Text>
        {extra?.xp ? <Text modifiers={[font({ size: 9, weight: 'heavy', design: 'rounded' }), foregroundStyle(c.goldInk), padding({ horizontal: 5, vertical: 1.5 }), background(c.gold, shapes.roundedRectangle({ cornerRadius: 5 }))]}>{extra.xp}</Text> : null}
        {extra?.icon ? <Image systemName={extra.icon} size={size - 1} color={ink} /> : null}
        <Spacer />
      </HStack>
    );
    // The lip is a darker rounded block peeking out 3pt below the face (a shadow would also draw under the label).
    return extra?.flat ? face : <VStack spacing={0} modifiers={[padding({ bottom: 3 }), background(extra?.amber ? '#C77F0A' : t.lip, shapes.roundedRectangle({ cornerRadius: 14 }))]}>{face}</VStack>;
  };

  // The week under Ollie, Monday to Sunday, a letter on each circle: green for a day studied, orange for today, pale for a day missed
  // and paler still for the days to come.
  const todayAt = props.week.findIndex((d) => d.today);
  const week = (
    <HStack spacing={1}>
      {props.week.map((day, i) => {
        const future = todayAt >= 0 && i > todayAt;
        const lit = day.on || day.today;
        return (
          <ZStack key={i} modifiers={[frame({ width: 14, height: 14 }), background(day.on ? c.green : day.today ? c.orange : future ? c.chipFuture : c.chipOff, shapes.circle())]}>
            <Text modifiers={[font({ size: 8, weight: 'heavy', design: 'rounded' }), foregroundStyle(lit ? '#FFFFFF' : c.muted)]}>{day.d}</Text>
          </ZStack>
        );
      })}
    </HStack>
  );

  const cardFill = { type: 'linearGradient' as const, colors: dark ? [t.dTop, t.dBottom] : [t.top, t.bottom], startPoint: { x: 0.5, y: 0 }, endPoint: { x: 0.5, y: 1 } };
  const rootMods = [frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' }), containerBackground(cardFill, 'widget'), widgetURL(props.url)];
  const eyebrow = (icon: SFSymbol, text: string, size: number) => (
    <HStack spacing={4}>
      <Image systemName={icon} size={size + 1} color={c.text} />
      <Text modifiers={[font({ size, weight: 'heavy', design: 'rounded' }), foregroundStyle(c.text), lineLimit(1), minimumScaleFactor(0.7)]}>{text}</Text>
      <Spacer />
    </HStack>
  );

  if (small) {
    return (
      <ZStack alignment="top" modifiers={rootMods}>
        <VStack alignment="leading" spacing={3} modifiers={[padding({ top: 11, bottom: 10, horizontal: 12 }), frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
          <HStack spacing={4}>
            {avatar(56, 58)}
            <Spacer />
            <VStack alignment="trailing" spacing={4}>
              {streakBadge(22, true)}
              {props.missions.length > 0 ? missionDots : null}
            </VStack>
          </HStack>
          <Spacer />
          {eyebrow(props.smallEyebrowIcon, props.smallEyebrow, 10)}
          <Text modifiers={[font({ size: 12, weight: 'heavy', design: 'rounded' }), foregroundStyle(c.ink), lineLimit(2), minimumScaleFactor(0.75), multilineTextAlignment('leading')]}>{props.smallTitle}</Text>
          {button(props.smallCta, 12, 5, { icon: props.smallCtaIcon, amber: done })}
        </VStack>
      </ZStack>
    );
  }

  return (
    <ZStack alignment="top" modifiers={rootMods}>
      <HStack spacing={9} modifiers={[padding({ top: 10, bottom: 10, horizontal: 12 }), frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
        <VStack spacing={4}>
          {avatar(98, 108)}
          {props.week.length > 0 ? week : null}
        </VStack>
        <VStack alignment="leading" spacing={3}>
          <HStack spacing={6}>
            {streakBadge(25)}
            <Spacer />
            {props.missions.length > 0 ? (
              missionRings(25)
            ) : props.cardIcon ? (
              <ZStack modifiers={[frame({ width: 36, height: 36 }), background(dark ? '#4A3A12' : '#FEF3C7', shapes.roundedRectangle({ cornerRadius: 12 }))]}>
                <Image systemName={props.cardIcon} size={18} color={c.amber} />
              </ZStack>
            ) : null}
          </HStack>
          {eyebrow(props.eyebrowIcon, props.eyebrow, 10)}
          <Text modifiers={[font({ size: 14, weight: 'heavy', design: 'rounded' }), foregroundStyle(c.ink), lineLimit(props.cardNote ? 1 : 2), minimumScaleFactor(0.7), multilineTextAlignment('leading')]}>{props.cardTitle}</Text>
          {props.cardNote ? (
            <HStack spacing={4} modifiers={[padding({ horizontal: 6, vertical: 3 }), background(c.noteBg, shapes.roundedRectangle({ cornerRadius: 8 }))]}>
              {props.cardNoteIcon ? <Image systemName={props.cardNoteIcon} size={9} color={c.label} /> : null}
              <Text modifiers={[font({ size: 10, weight: 'bold' }), foregroundStyle(c.label), lineLimit(1), minimumScaleFactor(0.7)]}>{props.cardNote}</Text>
              <Spacer />
            </HStack>
          ) : null}
          <Spacer />
          {button(props.cta, 12, 6, { xp: props.ctaXp, icon: props.ctaIcon, amber: done, flat: done })}
        </VStack>
      </HStack>
    </ZStack>
  );
};

/** The one widget; `app.json` lists it under the `expo-widgets` plugin with the same name. */
export default createWidget<OllieWidgetProps>('OllieWidget', ollieWidget);
