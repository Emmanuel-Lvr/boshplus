import { Image } from 'expo-image';
import { View } from 'react-native';
import Animated, { interpolateColor, useAnimatedProps, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop as SvgStop } from 'react-native-svg';

import { avatarImage } from '@/avatars';
import { K, T, kp } from '@/components/kit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { GameIcon } from '@/components/ui/GameIcon';
import { useT } from '@/i18n';
import { formatDuration } from '@/lib/study-time';

import { EASE, MomentOverlay, Part, RollText, kf } from './kit';

const L = 5200;
const R = 80;
const RING = 2 * Math.PI * R;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function Ring({ t }: { t: SharedValue<number> }) {
  const props = useAnimatedProps(() => ({
    strokeDashoffset: kf(t.value, L, [[0, 24], [16, 0]]),
    stroke: interpolateColor(kf(t.value, L, [[23, 0], [26, 1]]), [0, 1], [K.blue, K.mint]),
  }));
  return <AnimatedCircle cx={90} cy={90} r={R} fill="none" strokeWidth={12} strokeLinecap="round" strokeDasharray={`${RING} ${RING}`} animatedProps={props} />;
}

/** Someone in the room, as the moment draws them: the avatar they chose, in a circle. */
export interface RoomFace {
  name: string;
  you: boolean;
  avatar?: string | null;
}

/**
 * Study Room finished (canvas "BoshPlus app animations", board 10): the ring's last second runs out and the timer flips over
 * with a bounce, the ring flashes green, everyone in the room hops one after another, and the session's minutes fly into this
 * week's study total, which rolls on.
 */
export function RoomDoneMoment({ faces, minutes, weekBefore, weekAfter, onDone }: { faces: RoomFace[]; minutes: number; weekBefore: number; weekAfter: number; onDone: () => void }) {
  const t = useT();
  const p = kp();
  const shown = faces.slice(0, 4);
  return (
    <MomentOverlay length={L} onDone={onDone} label={t('mo.room.a11y', { min: minutes })}>
      {(c) => (
        <>
          <View style={{ position: 'absolute', left: 195, top: 160, width: 0, height: 0 }}>
            <Part
              t={c}
              style={{ position: 'absolute', left: -90, top: -90, width: 180, height: 180 }}
              anim={(v) => {
                'worklet';
                return { opacity: kf(v, L, [[23, 0], [26, 0.9], [36, 0]], EASE.out), transform: [{ scale: kf(v, L, [[23, 0.9], [36, 1.5]], EASE.out) }] };
              }}
            >
              <Svg width={180} height={180}>
                <Defs>
                  <RadialGradient id="mo-room-flash" cx="50%" cy="50%" r="50%">
                    <SvgStop offset="0" stopColor="#22C55E" stopOpacity={0.45} />
                    <SvgStop offset="0.7" stopColor="#22C55E" stopOpacity={0} />
                  </RadialGradient>
                </Defs>
                <Circle cx={90} cy={90} r={90} fill="url(#mo-room-flash)" />
              </Svg>
            </Part>
            <Svg width={180} height={180} viewBox="0 0 180 180" style={{ position: 'absolute', left: -90, top: -90, transform: [{ rotate: '-90deg' }] }}>
              <Circle cx={90} cy={90} r={R} fill="none" stroke={p.track} strokeWidth={12} />
              <Ring t={c} />
            </Svg>
            <View style={{ position: 'absolute', left: -60, top: -60, width: 120, height: 120, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
              <Part
                t={c}
                anim={(v) => {
                  'worklet';
                  return { transform: [{ rotate: `${kf(v, L, [[16, 0], [24, 200], [28, 170], [32, 180]], EASE.back)}deg` }, { scale: kf(v, L, [[16, 1], [24, 1.15], [28, 0.98], [32, 1]], EASE.back) }] };
                }}
              >
                <GameIcon name="timer" size={45} />
              </Part>
              <View style={{ height: 26, overflow: 'hidden' }}>
                <Part
                  t={c}
                  style={{ alignItems: 'center' }}
                  anim={(v) => {
                    'worklet';
                    return { transform: [{ translateY: v < (16 / 100) * L ? 0 : -26 }] };
                  }}
                >
                  <T size={22} lh={26} w="900">
                    0:01
                  </T>
                  <T size={22} lh={26} w="900">
                    {t('mo.room.done')}
                  </T>
                </Part>
              </View>
            </View>
          </View>

          {/* the room */}
          <View style={{ position: 'absolute', left: 18, right: 18, top: 288, flexDirection: 'row', justifyContent: 'center', gap: 22 }}>
            {shown.map((f, i) => {
              const at = 30 + 6 * i;
              return (
                <View key={`${f.name}-${i}`} style={{ alignItems: 'center', gap: 4 }}>
                  <Part
                    t={c}
                    style={{ position: 'absolute', top: -34, paddingVertical: 3, paddingHorizontal: 9, borderRadius: 12, backgroundColor: p.card, boxShadow: `0 2px 0 0 ${p.line}` }}
                    anim={(v) => {
                      'worklet';
                      return { opacity: kf(v, L, [[at + 1, 0], [at + 5, 1], [86, 1], [92, 0]]), transform: [{ translateY: kf(v, L, [[at + 1, 8], [at + 5, 0]], EASE.back) }, { scale: kf(v, L, [[at + 1, 0.6], [at + 5, 1]], EASE.back) }] };
                    }}
                  >
                    <T size={12} w="900" numberOfLines={1}>
                      {t('mo.room.done')}
                    </T>
                  </Part>
                  <Part
                    t={c}
                    style={{ width: 56, height: 56, borderRadius: 999, borderWidth: 3, borderColor: p.card, boxShadow: `0 3px 0 0 ${p.line}`, backgroundColor: p.track, overflow: 'hidden' }}
                    anim={(v) => {
                      'worklet';
                      return { transform: [{ translateY: kf(v, L, [[at, 0], [at + 4, -18], [at + 8, 0]], EASE.back) }] };
                    }}
                  >
                    <Image source={avatarImage(f.avatar)} contentFit="cover" style={{ width: '100%', height: '100%' }} accessible={false} />
                  </Part>
                  <T size={12} w="800" color={p.sub} numberOfLines={1} style={{ maxWidth: 72 }}>
                    {f.you ? t('mo.room.you') : f.name}
                  </T>
                </View>
              );
            })}
          </View>

          <Part
            t={c}
            style={{ position: 'absolute', left: 120, top: 370, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: K.blue }}
            anim={(v) => {
              'worklet';
              return {
                opacity: kf(v, L, [[50, 0], [53, 1], [62, 1], [64, 0]]),
                transform: [{ translateX: kf(v, L, [[50, 0], [53, 0], [62, 190], [64, 190]], EASE.inOut) }, { translateY: kf(v, L, [[50, 0], [53, -10], [62, 62], [64, 62]], EASE.inOut) }, { scale: kf(v, L, [[50, 0.8], [53, 1.1], [62, 0.7], [64, 0.5]], EASE.inOut) }],
              };
            }}
          >
            <T size={13} w="900" color="#ffffff">
              {t('mo.room.plus', { min: minutes })}
            </T>
          </Part>
          <Part
            t={c}
            style={{ position: 'absolute', left: 18, right: 18, top: 410, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, backgroundColor: p.card, boxShadow: `0 3px 0 0 ${p.line}` }}
            anim={(v) => {
              'worklet';
              return { transform: [{ scale: kf(v, L, [[62, 1], [65, 1.08], [68, 1]], EASE.back) }] };
            }}
          >
            <ArtIcon name="room-join" size={34} />
            <T size={14} w="800" style={{ flex: 1 }}>
              {t('mo.room.week')}
            </T>
            <RollText t={c} length={L} from={62} to={68} height={20}>
              <T size={15} lh={20} w="900" color={p.primary} style={{ textAlign: 'right' }}>
                {formatDuration(weekBefore)}
              </T>
              <T size={15} lh={20} w="900" color={p.primary} style={{ textAlign: 'right' }}>
                {formatDuration(weekAfter)}
              </T>
            </RollText>
          </Part>
        </>
      )}
    </MomentOverlay>
  );
}
