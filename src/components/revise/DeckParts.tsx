import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, Keyframe, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { images } from '@/assets';
import { Col, IconBtn, K, KPill, Row, T, kp, type SegState } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Eyebrow, SoftCard } from '@/components/kit/SoftParts';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { isDark } from '@/theme';

/**
 * The revision deck's progress bar, the coloured top of a card and the "Deck cleared" moment (canvases "Flashcards redesign"
 * and "BoshPlus Mistakes + Revision redesign"). All stand still with
 * Reduce Motion on.
 */

function setValue<T>(shared: { value: T }, next: T) {
  'worklet';
  shared.value = next;
}

/**
 * One segment per card: green remembered, red forgotten, violet for the card on top. The violet one glows softly and a light
 * glints across it every couple of seconds; a segment fills in from the left the moment its card is graded.
 */
export function ShimmerSegs({ items, calm, accessibilityLabel }: { items: SegState[]; calm: boolean; accessibilityLabel: string }) {
  const track = isDark() ? soft().track : '#dcd5fb';
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={accessibilityLabel} style={{ flex: 1, flexDirection: 'row', gap: items.length > 12 ? 3 : 5, paddingVertical: 3 }}>
      {items.map((s, i) => (
        <View key={i} style={{ flex: 1, height: 10, borderRadius: 999, backgroundColor: track, boxShadow: s === 'now' ? '0 0 8px rgba(124,77,255,0.45)' : undefined }}>
          <View style={{ flex: 1, borderRadius: 999, overflow: 'hidden' }}>
            {s === 'off' ? null : <Fill key={s} colour={FILL[s]} grow={!calm && (s === 'ok' || s === 'no')} />}
            {s === 'now' && !calm ? <Glint /> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

const FILL: Record<SegState, string> = { off: 'transparent', on: K.blue, ok: K.mint, no: K.rose, now: K.violet };

/** The segment's colour, growing in from the left when its card has just been graded. */
function Fill({ colour, grow }: { colour: string; grow: boolean }) {
  const w = useSharedValue(grow ? 0 : 1);
  useEffect(() => {
    if (grow) setValue(w, withTiming(1, { duration: 450, easing: Easing.out(Easing.cubic) }));
  }, [grow, w]);
  const style = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, borderRadius: 999, backgroundColor: colour }, style]} />;
}

/** A soft band of light (bright in the middle, fading at both edges) that glints across, rests, and glints again. */
function Glint() {
  const x = useSharedValue(0);
  useEffect(() => {
    setValue(x, withRepeat(withSequence(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.cubic) }), withDelay(700, withTiming(0, { duration: 0 }))), -1, false));
  }, [x]);
  const style = useAnimatedStyle(() => ({ left: `${-70 + 170 * x.value}%` }));
  return (
    <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, width: '70%' }, style]}>
      <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.85)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1 }} />
    </Animated.View>
  );
}

const fan = (x: number, rotate: number, delay: number) =>
  typeof Keyframe === 'function'
    ? new Keyframe({
        0: { opacity: 0, transform: [{ translateX: 0 }, { translateY: 60 }, { rotate: '0deg' }] },
        100: { opacity: 1, transform: [{ translateX: x }, { translateY: rotate === 0 ? -8 : 8 }, { rotate: `${rotate}deg` }], easing: Easing.out(Easing.back(1.3)) },
      })
        .duration(700)
        .delay(delay)
    : undefined;
const FAN_LEFT = fan(-70, -14, 0);
const FAN_RIGHT = fan(70, 14, 80);
const FAN_MIDDLE = fan(0, 0, 160);
const bounce = (delay: number) =>
  typeof Keyframe === 'function'
    ? new Keyframe({
        0: { opacity: 0, transform: [{ scale: 0.6 }] },
        60: { opacity: 1, transform: [{ scale: 1.12 }] },
        100: { opacity: 1, transform: [{ scale: 1 }] },
      })
        .duration(500)
        .delay(delay)
    : undefined;
const TITLE_IN = bounce(500);
const PILLS_IN = bounce(700);

/** The coloured top of a card: what kind it is, the lesson it came from, and a button to hear it. */
export function CardBand({ colour, art, label, topic, tag, listening, listenLabel, onListen }: { colour: string; art: ArtName; label: string; topic: string; tag?: string; listening: boolean; listenLabel: string; onListen: () => void }) {
  return (
    <Row gap={10} style={{ minHeight: 60, paddingVertical: 8, paddingLeft: 12, paddingRight: 4, backgroundColor: colour }}>
      <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' }}>
        <ArtIcon name={art} size={34} />
      </View>
      <Col f1 gap={1}>
        <Eyebrow color="#ffffff">{label}</Eyebrow>
        <T k="sm" size={14} lh={19} w="700" color="#ffffff" numberOfLines={2}>
          {topic}
        </T>
      </Col>
      {/* In a box of its own: a pill sits at the top of a row otherwise. */}
      {tag ? (
        <View>
          <KPill fill="gold" label={tag} />
        </View>
      ) : null}
      <IconBtn icon={listening ? 'stop' : 'volume_up'} color="#ffffff" label={listenLabel} onPress={onListen} />
    </Row>
  );
}

/** A line of "When they come back": the day, a bar as long as its share of the cards, and how many. */
export interface ForecastRow {
  day: string;
  cards: string;
  n: number;
}

/**
 * The end of the deck: three cards fan out with Ollie on the middle one, then the title, what was remembered and the XP bounce
 * in, and the days the cards come back.
 */
export function DeckCleared({ title, line, xp, forecast, forecastTitle, forecastNote, calm }: { title: string; line: string; xp: number; forecast: ForecastRow[]; forecastTitle: string; forecastNote: string; calm: boolean }) {
  const p = kp();
  const s = soft();
  const card = { position: 'absolute' as const, left: 35, top: 20, width: 130, height: 172, borderRadius: 22 };
  const most = Math.max(1, ...forecast.map((r) => r.n));
  return (
    <View style={{ alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, gap: 8 }}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 200, height: 222 }}>
        <Animated.View entering={calm ? undefined : FAN_LEFT} style={[card, { backgroundColor: '#cfc2ff', boxShadow: '0 5px 0 0 #b3a1f5' }, calm ? { transform: [{ translateX: -70 }, { translateY: 8 }, { rotate: '-14deg' }] } : null]} />
        <Animated.View entering={calm ? undefined : FAN_RIGHT} style={[card, { backgroundColor: K.gold, boxShadow: `0 5px 0 0 ${K.goldEdge}` }, calm ? { transform: [{ translateX: 70 }, { translateY: 8 }, { rotate: '14deg' }] } : null]} />
        <Animated.View entering={calm ? undefined : FAN_MIDDLE} style={[card, { backgroundColor: p.card, boxShadow: `0 5px 0 0 ${s.bigLip}`, alignItems: 'center', justifyContent: 'center' }, calm ? { transform: [{ translateY: -8 }] } : null]}>
          <Image source={images.celebrate} contentFit="contain" style={{ width: 118, height: 118 }} accessible={false} accessibilityIgnoresInvertColors />
        </Animated.View>
      </View>
      <Animated.View entering={calm ? undefined : TITLE_IN}>
        <T k="h1" size={30} lh={36} center accessibilityRole="header">
          {title}
        </T>
      </Animated.View>
      <T size={17} lh={24} w="700" center color={p.sub}>
        {line}
      </T>
      {xp > 0 ? (
        <Animated.View entering={calm ? undefined : PILLS_IN} style={{ marginTop: 4 }}>
          <KPill xp lg icon="bolt" label={`+${xp} XP`} />
        </Animated.View>
      ) : null}
      {forecast.length ? (
        <SoftCard style={{ alignSelf: 'stretch', marginTop: 14 }}>
          <T k="h3" size={17} lh={23} w="900" accessibilityRole="header" style={{ marginBottom: 6 }}>
            {forecastTitle}
          </T>
          {forecast.map((r) => (
            <Row key={r.day} gap={10} accessible accessibilityLabel={`${r.day}: ${r.cards}`} style={{ minHeight: 34 }}>
              <T w="800" lh={20} style={{ width: 96 }}>
                {r.day}
              </T>
              <View style={{ flex: 1, height: 12, borderRadius: 6, backgroundColor: s.track }}>
                <View style={{ width: `${Math.round((r.n / most) * 100)}%`, height: 12, borderRadius: 6, backgroundColor: K.violet }} />
              </View>
              <T w="800" lh={20} style={{ minWidth: 60, textAlign: 'right' }}>
                {r.cards}
              </T>
            </Row>
          ))}
          <T k="sm" size={14} lh={20} w="600" color={p.sub} style={{ marginTop: 6 }}>
            {forecastNote}
          </T>
        </SoftCard>
      ) : null}
    </View>
  );
}
