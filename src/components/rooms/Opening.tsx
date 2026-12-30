import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { ZoomIn, useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { T } from '@/components/kit';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { subjectName } from '@/rooms/quiz/bank';
import type { RoomState } from '@/rooms/quiz/types';

import { BULB, PLATE, seatsOf, stageLook, useStageSize } from './stage/look';
import { Middle, Plate } from './stage/parts';
import { Curtain, Stage } from './stage/Stage';
import { Stand } from './stage/Stand';

const PLACES = [
  { x: 195, y: 730, s: 1.12 },
  { x: 70, y: 700, s: 0.98 },
  { x: 320, y: 700, s: 0.98 },
  { x: 120, y: 560, s: 0.78 },
  { x: 270, y: 560, s: 0.78 },
];
const BULBS = 24;
/** How far the curtain is open at 3, 2, 1 and GO. */
const OPEN: Record<string, number> = { '3': 0.08, '2': 0.4, '1': 0.72 };

/** 3, 2, 1, GO while the curtain opens on the players: from the server's countdown end, so every phone shows the same number. */
export function Opening({ state, nowMs }: { state: RoomState; nowMs: number }) {
  const t = useT();
  const calm = useReducedMotion();
  const size = useStageSize(844);
  const left = state.room.phaseEndsAt ? Math.max(0, Date.parse(state.room.phaseEndsAt) - nowMs) : 0;
  const s = Math.ceil(left / 1000);
  // The countdown lasts 4 s: 3, 2, 1, then GO for the last second.
  const label = s >= 2 ? String(Math.min(3, s - 1)) : t('qr.go');
  const go = s < 2;
  useEffect(() => {
    if (go) {
      haptic.success();
      playSound('start');
    } else haptic.tap();
  }, [go, label]);

  const { k } = size;
  const d = 260 * k;
  const lit = go ? BULBS : Math.ceil((BULBS * ((left % 1000) || 1000)) / 1000);
  const seats = seatsOf(state.players, state.room.mode === 'teams').slice(0, PLACES.length);
  return (
    <View style={{ flex: 1, backgroundColor: stageLook().wall }}>
      <Stage size={size} floor={240} sides={false}>
        {[3, 4, 1, 2, 0].map((i) => {
          const seat = seats[i];
          const place = PLACES[i];
          return seat ? <Stand key={seat.player.pid} avatar={seat.player.avatar} name={seat.player.you ? t('qr.you') : seat.player.name} paint={seat.paint} x={size.x(place.x)} y={size.y(place.y)} s={place.s * k} on={go} mood={go ? 'joy' : null} /> : null;
        })}
        <Curtain w={size.w} h={size.h} open={calm ? 0.8 : (OPEN[label] ?? 0.96)} />
      </Stage>
      <View accessible accessibilityLiveRegion="assertive" accessibilityLabel={label} style={{ position: 'absolute', left: (size.w - d) / 2, top: size.y(150), width: d, height: d, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={d} height={d} viewBox="0 0 260 260" style={{ position: 'absolute' }}>
          <Circle cx={130} cy={130} r={122} fill={PLATE} />
          <Circle cx={130} cy={130} r={88} fill="#7c4dff" />
          {Array.from({ length: BULBS }, (_, i) => (
            <Circle key={i} cx={130 + 106 * Math.sin((i * Math.PI) / 12)} cy={130 - 106 * Math.cos((i * Math.PI) / 12)} r={7} fill={BULB} opacity={i < lit ? 1 : 0.18} />
          ))}
        </Svg>
        <Animated.View key={label} entering={calm ? undefined : ZoomIn.springify().damping(12).stiffness(220)}>
          <T size={(label.length > 2 ? 40 : go ? 80 : 120) * k} lh={(label.length > 2 ? 50 : go ? 92 : 134) * k} w="900" center color="#ffffff" maxFontSizeMultiplier={1} style={{ maxWidth: 170 * k }}>
            {label}
          </T>
        </Animated.View>
      </View>
      <Middle top={size.y(92)}>
        <Plate big label={t('qr.getReady')} />
      </Middle>
      <Middle top={size.h - 90 * k}>
        <Plate big label={[subjectName(state.room.subject), t('qr.nQuestions', { n: state.room.questionCount })].join(', ')} />
      </Middle>
    </View>
  );
}
