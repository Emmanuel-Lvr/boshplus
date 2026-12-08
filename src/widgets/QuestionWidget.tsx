import { HStack, Image, Link, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  background,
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
  resizable,
  shadow,
  shapes,
  widgetAccentedRenderingMode,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { QuestionWidgetProps } from './extras';

/**
 * Ollie's question: one question a day, from the questions already saved for the lessons the student finished. A soft violet card
 * (violet is Ollie and AI in BoshPlus) with Ollie thinking in the corner. On the medium card each answer is its own link: tapping
 * one opens the question in the app with that answer picked, and the app says whether it was right. The small card opens the
 * question to answer there.
 *
 * Same rules as OllieWidget.tsx: the `'widget'` function runs in a tiny separate runtime, and its name is lower-case on purpose.
 */
const questionWidget = (props: QuestionWidgetProps, environment: WidgetEnvironment) => {
  'widget';

  const LILITA = 'LilitaOne';
  const BOLD = 'Fredoka-Bold';
  const SEMI = 'Fredoka-SemiBold';
  const dark = environment.colorScheme === 'dark';
  const t = dark
    ? { bg: '#35275F', ink: '#F5EEFF', accent: '#CDBDFF', chip: '#2D2D45', lip: '#1A1A2B', letterBg: '#5B44A8' }
    : { bg: '#E8DEFF', ink: '#191930', accent: '#5E25E1', chip: '#FFFFFF', lip: '#CDBDFF', letterBg: '#E8DEFF' };
  const small = environment.widgetFamily === 'systemSmall';
  const asking = props.state === 'ask';
  const rootMods = [frame({ maxWidth: 10000, maxHeight: 10000 }), containerBackground(t.bg, 'widget'), widgetURL(props.url)];
  const header = (
    <HStack spacing={4}>
      <Image systemName="sparkles" size={13} color={t.accent} />
      <Text modifiers={[font({ family: BOLD, size: 10 }), kerning(0.7), foregroundStyle(t.accent), lineLimit(1)]}>{props.label ? `OLLIE'S QUESTION · ${props.label}` : "OLLIE'S QUESTION"}</Text>
    </HStack>
  );
  const prompt = (lines: number) => (
    <Text modifiers={[font({ family: SEMI, size: 16 }), foregroundStyle(t.ink), lineLimit(lines), minimumScaleFactor(0.75), multilineTextAlignment('leading')]}>{asking ? props.prompt : props.message}</Text>
  );

  if (small) {
    return (
      <VStack alignment="leading" spacing={6} modifiers={[...rootMods, padding({ all: 14 })]}>
        <HStack spacing={4}>
          <Image systemName="sparkles" size={13} color={t.accent} />
          <Text modifiers={[font({ family: BOLD, size: 10 }), kerning(0.7), foregroundStyle(t.accent)]}>{"OLLIE'S QUESTION"}</Text>
        </HStack>
        {prompt(4)}
        <Spacer />
        {asking ? (
          <HStack spacing={4} modifiers={[frame({ maxWidth: 10000, minHeight: 32, maxHeight: 32 }), background('#7748FA', shapes.roundedRectangle({ cornerRadius: 12 })), shadow({ radius: 0, x: 0, y: 3, color: '#5A2EE6' })]}>
            <Text modifiers={[font({ family: LILITA, size: 16 }), foregroundStyle('#FFFFFF')]}>Answer</Text>
            <Image systemName="arrow.right" size={12} color="#FFFFFF" />
          </HStack>
        ) : null}
      </VStack>
    );
  }

  // Two answers to a row; each is a link of its own (WidgetKit allows several on a medium card).
  const rows = [props.options.slice(0, 2), props.options.slice(2, 4)].filter((r) => r.length > 0);
  return (
    <ZStack alignment="bottomTrailing" modifiers={rootMods}>
      {props.mascot ? (
        <Image uiImage={props.mascot} modifiers={[resizable(), widgetAccentedRenderingMode('fullColor'), frame({ width: 100, height: 100 }), offset({ x: 8, y: 8 }), accessibilityLabel('Professor Ollie thinking')]} />
      ) : null}
      <VStack alignment="leading" spacing={6} modifiers={[padding({ top: 14, bottom: 14, leading: 16, trailing: 16 }), frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
        {header}
        <VStack modifiers={[padding({ trailing: 80 })]}>{prompt(2)}</VStack>
        <Spacer />
        {asking
          ? rows.map((row, r) => (
              <HStack key={r} spacing={6} modifiers={[padding({ trailing: 84 })]}>
                {row.map((o) => (
                  <Link key={o.letter} destination={o.url} modifiers={[accessibilityLabel(`Answer ${o.letter}: ${o.text}`)]}>
                    <HStack spacing={6} modifiers={[padding({ leading: 4, trailing: 8 }), frame({ maxWidth: 10000, minHeight: 28, maxHeight: 28, alignment: 'leading' }), background(t.chip, shapes.roundedRectangle({ cornerRadius: 10 })), shadow({ radius: 0, x: 0, y: 3, color: t.lip })]}>
                      <ZStack modifiers={[frame({ width: 20, height: 20 }), background(t.letterBg, shapes.roundedRectangle({ cornerRadius: 7 }))]}>
                        <Text modifiers={[font({ family: LILITA, size: 13 }), foregroundStyle(t.accent)]}>{o.letter}</Text>
                      </ZStack>
                      <Text modifiers={[font({ family: SEMI, size: 13 }), foregroundStyle(t.ink), lineLimit(1), minimumScaleFactor(0.7)]}>{o.text}</Text>
                    </HStack>
                  </Link>
                ))}
              </HStack>
            ))
          : null}
      </VStack>
    </ZStack>
  );
};

/** Listed in app.json under the `expo-widgets` plugin with the same name. */
export default createWidget<QuestionWidgetProps>('QuestionWidget', questionWidget);
