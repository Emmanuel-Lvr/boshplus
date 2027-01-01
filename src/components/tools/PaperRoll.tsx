import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { T } from '@/components/kit';

/** The till's paper stays light in dark mode, so its inks are fixed. */
export const PAPER = { bg: '#ffffff', ink: '#191930', sub: '#5b5b74', line: '#d9d5ea', ok: '#0c5f2c', no: '#a8123a' };

const TEETH = 30;
/** The cut edge of the paper, teeth up or down. */
export const CutEdge = ({ down }: { down?: boolean }) => (
  <Svg width="100%" height={8} viewBox="0 0 330 8" preserveAspectRatio="none" style={{ display: 'flex', marginVertical: down ? 0 : 0 }}>
    <Path d={`M0 ${down ? 0 : 8}${Array.from({ length: TEETH }, (_, i) => `L${i * 11 + 5.5} ${down ? 8 : 0}L${i * 11 + 11} ${down ? 0 : 8}`).join('')}Z`} fill={PAPER.bg} />
  </Svg>
);

/** A sum and its answer on the paper. */
export const RollLine = ({ sum, answer }: { sum: string; answer: string }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, minHeight: 33, alignItems: 'center', borderBottomWidth: 1.5, borderStyle: 'dashed', borderBottomColor: PAPER.line }}>
    <T size={17} lh={24} w="700" color={PAPER.sub} numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ flex: 1 }}>
      {sum}
    </T>
    <T size={17} lh={24} w="900" color={PAPER.ink} numberOfLines={1} maxFontSizeMultiplier={1.1}>
      {answer}
    </T>
  </View>
);

/**
 * The paper roll that comes out of the calculator's slot. The newest line is at the bottom, by the slot; the paper moves up a
 * line each time `feed` changes, and out of the slot when the calculator opens.
 */
export function PaperRoll({ height, feed, children }: { height: number; feed: string; children: ReactNode }) {
  const calm = useReducedMotion();
  const v = useSharedValue(calm ? 0 : 74);
  useEffect(() => {
    if (calm) return;
    const ease = Easing.bezier(0.3, 1.2, 0.4, 1);
    v.value = withSequence(withTiming(feed ? 33 : 74, { duration: 1 }), withTiming(0, { duration: 450, easing: ease }));
  }, [calm, feed, v]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: v.value }] }));
  return (
    <View>
      <View style={{ height, marginHorizontal: 14, overflow: 'hidden', justifyContent: 'flex-end' }}>
        <Animated.View style={anim}>
          <CutEdge />
          <View style={{ backgroundColor: PAPER.bg, paddingHorizontal: 18, paddingTop: 8, paddingBottom: 12 }}>{children}</View>
        </Animated.View>
      </View>
      <View pointerEvents="none" style={{ height: 24, borderRadius: 12, marginTop: -6, marginBottom: 5, backgroundColor: '#7c4dff', boxShadow: '0 5px 0 0 #5a2fd6' }}>
        <View style={{ position: 'absolute', left: 12, right: 12, top: 4, height: 5, borderRadius: 3, backgroundColor: '#2c1a78' }} />
      </View>
    </View>
  );
}
