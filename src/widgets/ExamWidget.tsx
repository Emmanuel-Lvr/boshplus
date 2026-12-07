import { AccessoryWidgetBackground, Gauge, HStack, Image, ProgressView, Rectangle, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  background,
  clipShape,
  containerBackground,
  contentTransition,
  font,
  foregroundStyle,
  frame,
  gaugeStyle,
  kerning,
  lineLimit,
  minimumScaleFactor,
  multilineTextAlignment,
  offset,
  padding,
  progressViewStyle,
  resizable,
  shapes,
  widgetAccentedRenderingMode,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { ExamWidgetProps } from './extras';

/**
 * The Exam countdown widget: the days left to the exam date the student set, and how far through their courses they are (in all on
 * the small card, per subject on the medium one). A deep BoshPlus "hero" card with Ollie in exam mode. With no exam date it says how
 * to add one. Tapping opens the academic profile, where the date and the study plan live.
 *
 * Same rules as OllieWidget.tsx: the `'widget'` function runs in a tiny separate runtime, and its name is lower-case on purpose.
 */
const examWidget = (props: ExamWidgetProps, environment: WidgetEnvironment) => {
  'widget';

  const family = environment.widgetFamily;
  const LILITA = 'LilitaOne';
  const BOLD = 'Fredoka-Bold';
  const SEMI = 'Fredoka-SemiBold';
  const counting = props.state === 'countdown' || props.state === 'today';

  if (family === 'accessoryCircular') {
    return (
      <ZStack modifiers={[widgetURL(props.url), accessibilityLabel(counting ? `${props.days} days to ${props.exam}, course ${props.coursePct}% done` : props.message)]}>
        <AccessoryWidgetBackground />
        {counting ? (
          // The ring is the course done; the middle is the days left. (On the lock screen 'circularCapacity' is the system's ring gauge.)
          <Gauge
            value={props.coursePct / 100}
            modifiers={[gaugeStyle('circularCapacity')]}
            currentValueLabel={
              <VStack spacing={0}>
                <Text modifiers={[font({ family: LILITA, size: 18 }), lineLimit(1), minimumScaleFactor(0.6)]}>{String(props.days)}</Text>
                <Text modifiers={[font({ family: BOLD, size: 7 })]}>{props.days === 1 ? 'DAY' : 'DAYS'}</Text>
              </VStack>
            }
          />
        ) : (
          <VStack spacing={1}>
            <Image systemName="graduationcap.fill" size={16} />
            <Text modifiers={[font({ family: BOLD, size: 8 })]}>SET DATE</Text>
          </VStack>
        )}
      </ZStack>
    );
  }
  if (family === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={2} modifiers={[widgetURL(props.url), frame({ maxWidth: 10000, alignment: 'leading' })]}>
        <HStack spacing={4}>
          <Image systemName="graduationcap.fill" size={12} />
          <Text modifiers={[font({ family: LILITA, size: 15 }), lineLimit(1), minimumScaleFactor(0.8)]}>{props.exam}</Text>
          <Spacer />
          {counting ? <Text modifiers={[font({ family: BOLD, size: 9 })]}>{props.state === 'today' ? 'TODAY' : `${props.days} D`}</Text> : null}
        </HStack>
        <Text modifiers={[font({ family: SEMI, size: 12 }), lineLimit(1), minimumScaleFactor(0.75)]}>{counting ? `Course ${props.coursePct}% done` : 'Add your exam date'}</Text>
        <ProgressView value={props.coursePct / 100} modifiers={[progressViewStyle('linear')]} />
      </VStack>
    );
  }

  const hero = '#2F3A85';
  const soft = '#DDE1FF';
  const small = family === 'systemSmall';
  const rootMods = [frame({ maxWidth: 10000, maxHeight: 10000 }), containerBackground(hero, 'widget'), widgetURL(props.url)];
  const pill = (
    <HStack spacing={4} modifiers={[padding({ leading: 6, trailing: 9, vertical: 3 }), background('#FFFFFF29', shapes.capsule())]}>
      <Image systemName="graduationcap.fill" size={11} color="#FFFFFF" />
      <Text modifiers={[font({ family: BOLD, size: 10 }), kerning(0.6), foregroundStyle('#FFFFFF'), lineLimit(1)]}>{props.dateLabel ? `${props.exam} · ${props.dateLabel}` : props.exam}</Text>
    </HStack>
  );
  // A bar of progress: a faint track with a filled part. Drawn from rectangles, since a system progress bar ignores its colours here.
  const bar = (pct: number, color: string, width: number) => (
    <ZStack alignment="leading" modifiers={[frame({ width, height: 8 })]}>
      <Rectangle modifiers={[foregroundStyle('#FFFFFF29'), frame({ width, height: 8 }), clipShape('capsule')]} />
      <Rectangle modifiers={[foregroundStyle(color), frame({ width: Math.max(8, (width * Math.min(100, pct)) / 100), height: 8 }), clipShape('capsule')]} />
    </ZStack>
  );
  const bigNumber = (size: number) =>
    props.state === 'today' ? (
      <Text modifiers={[font({ family: LILITA, size: size * 0.6 }), foregroundStyle('#FFFFFF')]}>Exam day!</Text>
    ) : (
      <Text modifiers={[font({ family: LILITA, size }), foregroundStyle('#FFFFFF'), lineLimit(1), minimumScaleFactor(0.6), contentTransition('numericText')]}>{String(props.days)}</Text>
    );
  const note = <Text modifiers={[font({ family: SEMI, size: 14 }), foregroundStyle('#FFFFFF'), lineLimit(3), minimumScaleFactor(0.8), multilineTextAlignment('leading')]}>{props.message}</Text>;

  if (small) {
    return (
      <VStack alignment="leading" spacing={0} modifiers={[...rootMods, padding({ all: 14 })]}>
        {pill}
        {counting ? (
          <VStack alignment="leading" spacing={0} modifiers={[padding({ top: 8 }), accessibilityLabel(`${props.days} days to go`)]}>
            {bigNumber(52)}
            {props.state === 'countdown' ? <Text modifiers={[font({ family: BOLD, size: 11 }), kerning(0.7), foregroundStyle(soft)]}>{props.daysWords}</Text> : null}
          </VStack>
        ) : (
          <VStack modifiers={[padding({ top: 8 })]}>{note}</VStack>
        )}
        <Spacer />
        <HStack modifiers={[padding({ bottom: 5 })]}>
          <Text modifiers={[font({ family: SEMI, size: 11 }), foregroundStyle(soft)]}>Course done</Text>
          <Spacer />
          <Text modifiers={[font({ family: BOLD, size: 11 }), foregroundStyle('#FFFFFF')]}>{`${props.coursePct}%`}</Text>
        </HStack>
        {bar(props.coursePct, '#FFC93C', 142)}
      </VStack>
    );
  }

  return (
    <ZStack alignment="bottomTrailing" modifiers={rootMods}>
      {props.mascot ? (
        <Image uiImage={props.mascot} modifiers={[resizable(), widgetAccentedRenderingMode('fullColor'), frame({ width: 132, height: 132 }), offset({ x: 6, y: 10 }), accessibilityLabel('Professor Ollie ready for the exam')]} />
      ) : null}
      <VStack alignment="leading" spacing={4} modifiers={[padding({ top: 14, bottom: 14, leading: 16, trailing: 132 }), frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
        {pill}
        {counting ? (
          <HStack alignment="firstTextBaseline" spacing={6} modifiers={[accessibilityLabel(`${props.days} days to go`)]}>
            {bigNumber(44)}
            {props.state === 'countdown' ? <Text modifiers={[font({ family: SEMI, size: 16 }), foregroundStyle(soft)]}>{props.days === 1 ? 'day to go' : 'days to go'}</Text> : null}
          </HStack>
        ) : (
          note
        )}
        <Spacer />
        {props.subjects.map((s) => (
          <HStack key={s.name} spacing={8} modifiers={[accessibilityLabel(`${s.name} ${s.pct}% done`)]}>
            <Text modifiers={[frame({ width: 70, alignment: 'leading' }), font({ family: SEMI, size: 11 }), foregroundStyle(soft), lineLimit(1), minimumScaleFactor(0.7)]}>{s.name}</Text>
            {bar(s.pct, s.color, 92)}
            <Text modifiers={[frame({ width: 32, alignment: 'trailing' }), font({ family: BOLD, size: 11 }), foregroundStyle('#FFFFFF')]}>{`${s.pct}%`}</Text>
          </HStack>
        ))}
      </VStack>
    </ZStack>
  );
};

/** Listed in app.json under the `expo-widgets` plugin with the same name. */
export default createWidget<ExamWidgetProps>('ExamWidget', examWidget);
