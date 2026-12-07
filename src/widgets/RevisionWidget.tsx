import { AccessoryWidgetBackground, HStack, Image, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  background,
  containerBackground,
  contentTransition,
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

import type { RevisionWidgetProps } from './extras';

/**
 * The Revision widget: how many flashcards Revise has for today and, on the medium card, the front of the next one. A calm lavender
 * BoshPlus card (dark in dark mode) with Ollie reading in the corner. Tapping opens Revise.
 *
 * Same rules as OllieWidget.tsx: the `'widget'` function runs in a tiny separate runtime (no hooks, nothing from outside the
 * function), and its name is lower-case so the React Compiler leaves it alone.
 */
const revisionWidget = (props: RevisionWidgetProps, environment: WidgetEnvironment) => {
  'widget';

  const family = environment.widgetFamily;
  const LILITA = 'LilitaOne';
  const BOLD = 'Fredoka-Bold';
  const SEMI = 'Fredoka-SemiBold';
  const due = props.state === 'due';

  if (family === 'accessoryCircular') {
    return (
      <ZStack modifiers={[widgetURL(props.url), accessibilityLabel(due ? `${props.count} ${props.countWords}` : props.line)]}>
        <AccessoryWidgetBackground />
        <VStack spacing={0}>
          <Image systemName="rectangle.stack.fill" size={13} />
          {due ? <Text modifiers={[font({ family: LILITA, size: 22 }), lineLimit(1), minimumScaleFactor(0.6)]}>{String(props.count)}</Text> : <Image systemName="checkmark" size={16} />}
          <Text modifiers={[font({ family: BOLD, size: 8 })]}>{due ? 'DUE' : 'DONE'}</Text>
        </VStack>
      </ZStack>
    );
  }
  if (family === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={2} modifiers={[widgetURL(props.url), frame({ maxWidth: 10000, alignment: 'leading' })]}>
        <HStack spacing={4}>
          <Image systemName="rectangle.stack.fill" size={12} />
          <Text modifiers={[font({ family: LILITA, size: 15 }), lineLimit(1), minimumScaleFactor(0.8)]}>{due ? `${props.count} ${props.count === 1 ? 'card' : 'cards'} due` : 'Revision'}</Text>
        </HStack>
        <Text modifiers={[font({ family: SEMI, size: 12 }), lineLimit(2), minimumScaleFactor(0.75)]}>{props.line}</Text>
      </VStack>
    );
  }

  const dark = environment.colorScheme === 'dark';
  const t = dark
    ? { bg: '#1E1E31', ink: '#E8E6FF', muted: '#B9BBD1', chip: '#262D73', accent: '#BBC3FF', card: '#2D2D45', lip: '#12121F' }
    : { bg: '#F5F2FF', ink: '#191930', muted: '#444656', chip: '#DEE0FF', accent: '#183CE6', card: '#FFFFFF', lip: '#E2DFFF' };
  const small = family === 'systemSmall';
  const rootMods = [frame({ maxWidth: 10000, maxHeight: 10000 }), containerBackground(t.bg, 'widget'), widgetURL(props.url)];
  const ollie = (size: number) =>
    props.mascot ? (
      <Image uiImage={props.mascot} modifiers={[resizable(), widgetAccentedRenderingMode('fullColor'), frame({ width: size, height: size }), offset({ x: 8, y: 6 }), accessibilityLabel('Professor Ollie reading')]} />
    ) : null;
  const header = (
    <HStack spacing={6}>
      <ZStack modifiers={[frame({ width: 24, height: 24 }), background(t.chip, shapes.roundedRectangle({ cornerRadius: 8 }))]}>
        <Image systemName="rectangle.stack.fill" size={12} color={t.accent} />
      </ZStack>
      <Text modifiers={[font({ family: BOLD, size: 11 }), kerning(0.7), foregroundStyle(t.muted)]}>REVISION</Text>
    </HStack>
  );
  const note = <Text modifiers={[font({ family: SEMI, size: 14 }), foregroundStyle(t.ink), lineLimit(3), minimumScaleFactor(0.8), multilineTextAlignment('leading')]}>{props.message}</Text>;

  if (small) {
    return (
      <ZStack alignment="bottomTrailing" modifiers={rootMods}>
        {ollie(88)}
        <VStack alignment="leading" spacing={2} modifiers={[padding({ all: 14 }), frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
          {header}
          {due ? (
            <VStack alignment="leading" spacing={0} modifiers={[padding({ top: 6 }), accessibilityLabel(`${props.count} ${props.countWords}`)]}>
              <Text modifiers={[font({ family: LILITA, size: 46 }), foregroundStyle(t.accent), contentTransition('numericText')]}>{String(props.count)}</Text>
              <Text modifiers={[font({ family: BOLD, size: 11 }), kerning(0.7), foregroundStyle(t.muted)]}>{props.countWords.toUpperCase()}</Text>
            </VStack>
          ) : (
            <VStack modifiers={[padding({ top: 6, trailing: 40 })]}>{note}</VStack>
          )}
          <Spacer />
          {due ? (
            <HStack spacing={4} modifiers={[padding({ horizontal: 12, vertical: 7 }), background('#3D5AFE', shapes.capsule()), shadow({ radius: 0, x: 0, y: 3, color: '#2741D9' })]}>
              <Text modifiers={[font({ family: LILITA, size: 15 }), foregroundStyle('#FFFFFF')]}>Revise</Text>
              <Image systemName="arrow.right" size={12} color="#FFFFFF" />
            </HStack>
          ) : null}
        </VStack>
      </ZStack>
    );
  }

  return (
    <ZStack alignment="bottomTrailing" modifiers={rootMods}>
      {ollie(124)}
      <VStack alignment="leading" spacing={6} modifiers={[padding({ top: 14, bottom: 14, leading: 16, trailing: 128 }), frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
        {header}
        {due ? (
          <HStack alignment="firstTextBaseline" spacing={6} modifiers={[accessibilityLabel(`${props.count} ${props.countWords}`)]}>
            <Text modifiers={[font({ family: LILITA, size: 32 }), foregroundStyle(t.accent), contentTransition('numericText')]}>{String(props.count)}</Text>
            <Text modifiers={[font({ family: SEMI, size: 16 }), foregroundStyle(t.ink), lineLimit(1), minimumScaleFactor(0.8)]}>{props.countWords}</Text>
          </HStack>
        ) : (
          note
        )}
        {due && props.cardFront ? (
          <VStack alignment="leading" spacing={2} modifiers={[padding({ horizontal: 10, vertical: 8 }), frame({ maxWidth: 10000, alignment: 'leading' }), background(t.card, shapes.roundedRectangle({ cornerRadius: 12 })), shadow({ radius: 0, x: 0, y: 3, color: t.lip })]}>
            <Text modifiers={[font({ family: BOLD, size: 10 }), kerning(0.6), foregroundStyle(t.muted), lineLimit(1)]}>{`${props.cardLabel ?? ''} · NEXT CARD`}</Text>
            <Text modifiers={[font({ family: SEMI, size: 14 }), foregroundStyle(t.ink), lineLimit(2), minimumScaleFactor(0.8), multilineTextAlignment('leading')]}>{props.cardFront}</Text>
          </VStack>
        ) : null}
      </VStack>
    </ZStack>
  );
};

/** Listed in app.json under the `expo-widgets` plugin with the same name. */
export default createWidget<RevisionWidgetProps>('RevisionWidget', revisionWidget);
