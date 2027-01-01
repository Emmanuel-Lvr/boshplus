import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, Pattern, Rect } from 'react-native-svg';

import { images } from '@/assets';
import { T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { cubic } from '@/components/moments/kit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { toolName } from '@/studytools/game/lab';
import { getTool, type ToolId } from '@/studytools/tools';

import { Shelf, toolInk } from './ToolKit';

/** The nine hooks, row by row. */
export const WALL: readonly ToolId[] = ['calculator', 'graph', 'unit-converter', 'formulas', 'periodic-table', 'chemistry', 'code', 'room', 'practical'];

const ROW = 122;
const HEIGHT = 496;
const FLIGHT = 620;
/** The box wobbles first, then the tools leave it one by one. */
const WOBBLE = 900;
const EACH = 90;

/** One tool on its hook: it flies out of the box, lands, and swings. */
function Hanging({ id, index, x, width, fresh, play, box, onOpen }: { id: ToolId; index: number; x: number; width: number; fresh: boolean; play: boolean; /** Where the box is, from the wall's top left. */ box: { x: number; y: number }; onOpen: () => void }) {
  const t = useT();
  const p = kp();
  const top = 12 + Math.floor(index / 3) * ROW;
  const fly = useSharedValue(play ? 0 : 1);
  const swing = useSharedValue(0);
  useEffect(() => {
    if (!play) return;
    const at = WOBBLE + index * EACH;
    fly.value = withDelay(at, withTiming(1, { duration: FLIGHT, easing: Easing.linear }));
    const s = (to: number, ms: number) => withTiming(to, { duration: ms, easing: Easing.inOut(Easing.sin) });
    swing.value = withDelay(at + FLIGHT - 120, withSequence(s(9, 160), s(-6.5, 300), s(4, 300), s(-2, 300), s(0, 280)));
  }, [fly, index, play, swing]);
  const dx = box.x - (x + width / 2);
  const dy = box.y - (top + 50);
  const flight = useAnimatedStyle(() => {
    const v = cubic(0.35, 1.35, 0.5, 1, fly.value);
    return { opacity: Math.min(1, fly.value * 5), transform: [{ translateX: dx * (1 - v) }, { translateY: dy * (1 - v) }, { scale: 0.18 + 0.82 * v }] };
  });
  const hang = useAnimatedStyle(() => ({ transform: [{ rotate: `${swing.value}deg` }] }));
  const name = toolName(id, t);
  const info = getTool(id)!;
  return (
    <Animated.View style={[{ position: 'absolute', left: x, top, width, height: 118 }, flight]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}${fresh ? `. ${t('tl.wall.newA11y')}` : ''}`}
        testID={`tool-${info.id}`}
        onPress={() => {
          haptic.tap();
          onOpen();
        }}
        style={{ flex: 1 }}
      >
        {({ pressed }) => (
          <View style={[{ flex: 1, alignItems: 'center' }, pressed ? { transform: [{ translateY: -8 }, { scale: 1.08 }] } : null]}>
            <Svg width={14} height={14} viewBox="0 0 14 14">
              <Circle cx={7} cy={7} r={6} fill="#7c4dff" />
              <Circle cx={5.5} cy={5.5} r={1.8} fill="#ffffff" />
            </Svg>
            <Animated.View style={[{ position: 'absolute', top: 0, width: 110, height: 92, alignItems: 'center', transformOrigin: '55px 6px' }, hang]}>
              <Svg width={110} height={24} viewBox="0 0 110 24" style={{ position: 'absolute', top: 0 }}>
                <Path d="M38 22L55 5l17 17" fill="none" stroke="#5a2fd6" strokeWidth={2.5} strokeLinejoin="round" />
              </Svg>
              <ArtIcon name={id} size={72} style={{ marginTop: 16 }} />
              {fresh ? (
                <View style={{ position: 'absolute', right: -2, top: 8, minHeight: 24, paddingHorizontal: 8, borderRadius: 12, justifyContent: 'center', backgroundColor: '#FFC93C' }}>
                  <T size={13} lh={18} w="900" color="#3f2f00" maxFontSizeMultiplier={1}>
                    {t('tl.wall.new')}
                  </T>
                </View>
              ) : null}
            </Animated.View>
            <T size={width < 104 ? 13.5 : 15} lh={20} w="900" center color={p.text} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.1} style={{ position: 'absolute', left: -2, right: -2, bottom: 4 }}>
              {name}
            </T>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

/** Ollie coming up from behind the shelf once the wall is full. */
function PopUp({ on, play, children, style }: { on: SharedValue<number>; play: boolean; children: React.ReactNode; style: object }) {
  const anim = useAnimatedStyle(() => {
    const v = play ? cubic(0.3, 1.4, 0.5, 1, on.value) : 1;
    return { opacity: play ? Math.min(1, on.value * 3) : 1, transform: [{ translateY: (1 - v) * 60 }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute' }, style, anim]}>
      {children}
    </Animated.View>
  );
}

/**
 * Ollie's tool wall: nine tools on a peg board, with the red box they came out of. On the first visit of the day the box wobbles
 * and the tools fly to their hooks. A yellow tag marks a tool the student has not opened yet.
 */
export function ToolWall({ opened, first, onOpen }: { opened: readonly string[]; first: boolean; onOpen: (id: ToolId) => void }) {
  const t = useT();
  const c = toolInk();
  const s = soft();
  const calm = useReducedMotion();
  const play = first && !calm;
  const [w, setW] = useState(0);
  const wobble = useSharedValue(0);
  const up = useSharedValue(0);
  useEffect(() => {
    if (!play) return;
    const r = (to: number) => withTiming(to, { duration: 110, easing: Easing.inOut(Easing.sin) });
    wobble.value = withDelay(200, withSequence(r(-4), r(5), r(-4), r(5), r(-2), r(0)));
    up.value = withDelay(WOBBLE + WALL.length * EACH + 200, withTiming(1, { duration: 520, easing: Easing.linear }));
  }, [play, up, wobble]);
  const box = useAnimatedStyle(() => ({ transform: [{ rotate: `${wobble.value}deg` }] }));
  const inner = Math.max(0, w - 16);
  const cell = inner / 3;
  return (
    <View>
      <View onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))} style={{ height: HEIGHT, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden', backgroundColor: c.stage }}>
        <Svg width="100%" height={384} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
          <Defs>
            <Pattern id="pegs" width={20} height={20} patternUnits="userSpaceOnUse">
              <Circle cx={10} cy={10} r={2} fill={c.peg} />
            </Pattern>
          </Defs>
          <Rect x={0} y={0} width="100%" height={384} fill="url(#pegs)" />
        </Svg>
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 34, bottom: -8, transformOrigin: '56px 112px' }, box]}>
          <ArtIcon name="study-tools" size={112} />
        </Animated.View>
        <PopUp on={up} play={play} style={{ right: 18, bottom: -4 }}>
          <Image source={images.lab} contentFit="contain" style={{ width: 84, height: 104 }} accessible={false} accessibilityIgnoresInvertColors />
        </PopUp>
        <PopUp on={up} play={play} style={{ right: 104, bottom: 54 }}>
          <View style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, borderBottomRightRadius: 4, backgroundColor: kp().card, boxShadow: `0 3px 0 0 ${s.lip}` }}>
            <T size={14} lh={19} w="900" maxFontSizeMultiplier={1.1}>
              {t('tl.wall.take')}
            </T>
          </View>
        </PopUp>
        {w > 0 || calm ? WALL.map((id, i) => <Hanging key={id} id={id} index={i} x={8 + (i % 3) * cell} width={cell || 110} fresh={!opened.includes(id)} play={play} box={{ x: 90, y: 402 }} onOpen={() => onOpen(id)} />) : null}
      </View>
      <Shelf />
    </View>
  );
}
