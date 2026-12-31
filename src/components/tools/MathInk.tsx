import { useEffect } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { T } from '@/components/kit';
import { parseMarkup, toPlainText, type MathNode } from '@/studytools/formulas/markup';
import { mathPieces } from '@/studytools/formulas/symbols';

/** One colour for each letter of a formula. All of them carry white text, and are read on a pale card. */
export const LETTER_COLOURS = ['#c2183f', '#1f5fd0', '#0c6b35', '#6a2fd0', '#a34a00', '#0b6b7a', '#8a1a6b', '#5a4a00'];

export interface Slot {
  value: string;
  /** The number has landed. */
  on: boolean;
}

interface Look {
  size: number;
  color: string;
  colours: Record<string, string>;
  slots?: Record<string, Slot>;
}

/** The dashed place of a letter, and the number that drops into it. */
function NumberSlot({ letter, slot, colour, size }: { letter: string; slot: Slot; colour: string; size: number }) {
  const calm = useReducedMotion();
  const v = useSharedValue(slot.on ? 1 : 0);
  useEffect(() => {
    v.value = calm ? (slot.on ? 1 : 0) : withTiming(slot.on ? 1 : 0, { duration: slot.on ? 650 : 0, easing: Easing.out(Easing.back(1.3)) });
  }, [calm, slot.on, v]);
  const fly = useAnimatedStyle(() => ({ opacity: Math.min(1, v.value * 5), transform: [{ translateY: (1 - v.value) * -130 }, { scale: 0.6 + 0.4 * v.value }] }));
  const ghost = useAnimatedStyle(() => ({ opacity: v.value > 0.7 ? 0 : 1 }));
  const box = { minWidth: size * 1.7, minHeight: size * 1.5, paddingHorizontal: size * 0.3, borderRadius: size * 0.32, alignItems: 'center', justifyContent: 'center' } as const;
  return (
    <View style={{ marginVertical: 3, marginHorizontal: 2 }}>
      <Animated.View style={[box, { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderWidth: 3, borderStyle: 'dashed', borderColor: colour }, ghost]}>
        <T size={size * 0.85} lh={size * 1.1} w="900" color={colour} maxFontSizeMultiplier={1}>
          {letter}
        </T>
      </Animated.View>
      <Animated.View style={[box, { backgroundColor: colour }, fly]}>
        <T size={size * 0.8} lh={size * 1.1} w="900" color="#ffffff" maxFontSizeMultiplier={1}>
          {slot.value}
        </T>
      </Animated.View>
    </View>
  );
}

function InkRow({ nodes, look }: { nodes: MathNode[]; look: Look }) {
  return (
    <>
      {mathPieces(nodes, Object.keys(look.colours)).map((x, i) => {
        if (x.key === undefined) return <InkNode key={i} node={x.node} look={look} />;
        const colour = look.colours[x.key];
        const slot = look.slots?.[x.key];
        if (slot) return <NumberSlot key={i} letter={x.text} slot={slot} colour={colour} size={look.size} />;
        const inked = { ...look, color: colour, colours: {}, slots: undefined };
        return (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <InkNode node={{ type: 'text', value: x.text }} look={inked} />
            {x.sub ? <InkNode node={{ type: 'sub', children: x.sub }} look={inked} /> : null}
          </View>
        );
      })}
    </>
  );
}

function InkNode({ node, look }: { node: MathNode; look: Look }) {
  const { size, color } = look;
  const small = { ...look, size: Math.max(11, Math.round(size * 0.66)) };
  switch (node.type) {
    case 'text':
      return (
        <T size={size} lh={Math.round(size * 1.35)} w="900" color={color} maxFontSizeMultiplier={1}>
          {node.value}
        </T>
      );
    case 'group':
      return <InkRow nodes={node.children} look={look} />;
    case 'sup':
    case 'sub':
      return (
        <View style={{ flexDirection: 'row', alignItems: 'center', transform: [{ translateY: size * (node.type === 'sup' ? -0.38 : 0.28) }] }}>
          <InkRow nodes={node.children} look={small} />
        </View>
      );
    case 'limits':
      return (
        <View style={{ alignItems: 'center', justifyContent: 'space-between', minHeight: size * 2.2 }}>
          <View style={{ flexDirection: 'row' }}>
            <InkRow nodes={node.sup} look={small} />
          </View>
          <View style={{ flexDirection: 'row' }}>
            <InkRow nodes={node.sub} look={small} />
          </View>
        </View>
      );
    case 'frac':
      return (
        <View style={{ alignItems: 'center', marginHorizontal: size * 0.12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 }}>
            <InkRow nodes={node.numerator} look={look} />
          </View>
          <View style={{ alignSelf: 'stretch', height: Math.max(2, size * 0.08), backgroundColor: color, marginVertical: 2, borderRadius: 2 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 }}>
            <InkRow nodes={node.denominator} look={look} />
          </View>
        </View>
      );
  }
}

/** A formula drawn as maths, each explained letter in its own colour. A long one slides sideways. */
export function MathInk({ markup, size = 20, color = '#191930', colours = {}, slots, center, fixed }: { markup: string; size?: number; color?: string; colours?: Record<string, string>; slots?: Record<string, Slot>; center?: boolean; /** Inside something that is pressed: it must not slide. */ fixed?: boolean }) {
  const row = (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: size * 0.1 }}>
      <InkRow nodes={parseMarkup(markup)} look={{ size, color, colours, slots }} />
    </View>
  );
  if (fixed) return <View style={{ flexDirection: 'row', overflow: 'hidden' }}>{row}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessible accessibilityLabel={toPlainText(markup)} style={{ flexGrow: 0, overflow: 'visible' }} contentContainerStyle={center ? { flexGrow: 1, justifyContent: 'center', alignItems: 'center' } : { alignItems: 'center' }}>
      {row}
    </ScrollView>
  );
}
