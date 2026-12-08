import { Image } from 'expo-image';
import { View } from 'react-native';
import { interpolateColor } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { images } from '@/assets';
import { K, T, kp } from '@/components/kit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';

import { EASE, MomentOverlay, Part, kf } from './kit';

const L = 5600;
/** Where each answer chip floats, and how far it flies to reach the card. */
const CHIPS = [
  { left: 28, top: 96, x: 40, y: 150, at: 10 },
  { left: 150, top: 120, x: -50, y: 150, at: 18 },
  { left: 70, top: 160, x: 10, y: 130, at: 26 },
] as const;

/**
 * Setup finished (canvas "BoshPlus app animations", board 11): the student's own answers float as chips and fly one by one
 * into a plan card, which ticks each line, fills its bar and gets a gold seal; then the card shrinks and flies up into Home,
 * which bumps, and Ollie cheers "Your plan is ready".
 */
export function SetupDoneMoment({ answers, rows, onDone }: { answers: string[]; rows: string[]; onDone: () => void }) {
  const t = useT();
  const p = kp();
  const tones = [
    { bg: p.tint, fg: p.onTint },
    { bg: p.mintBg, fg: p.mintInk },
    { bg: p.goldBg, fg: p.goldInk },
  ];
  return (
    <MomentOverlay length={L} onDone={onDone} label={t('mo.setup.ready')}>
      {(c) => (
        <>
          <Part
            t={c}
            style={{ position: 'absolute', right: 18, top: 52, width: 48, height: 48, borderRadius: 16, boxShadow: `0 3px 0 0 ${p.line}`, alignItems: 'center', justifyContent: 'center' }}
            anim={(v) => {
              'worklet';
              return { backgroundColor: interpolateColor(kf(v, L, [[65, 0], [68, 1]]), [0, 1], [p.card, p.goldBg]), transform: [{ scale: kf(v, L, [[65, 1], [68, 1.25], [72, 1]], EASE.back) }] };
            }}
          >
            <Svg width={26} height={26} viewBox="0 0 24 24" accessibilityLabel={t('mo.setup.home')}>
              <Path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" fill={K.blue} />
            </Svg>
          </Part>

          {/* the answers, floating before they fly in */}
          {answers.slice(0, 3).map((a, i) => {
            const chip = CHIPS[i];
            return (
              <Part
                key={i}
                t={c}
                style={{ position: 'absolute', left: chip.left, top: chip.top, maxWidth: 390 - chip.left - 18, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, backgroundColor: tones[i].bg }}
                anim={(v) => {
                  'worklet';
                  const f = kf(v, L, [[chip.at, 0], [chip.at + 8, 1]], EASE.inOut);
                  return { opacity: kf(v, L, [[chip.at, 1], [chip.at + 8, 0]]), transform: [{ translateX: chip.x * f }, { translateY: chip.y * f }, { scale: 1 - 0.5 * f }] };
                }}
              >
                <T size={13} w="900" color={tones[i].fg} numberOfLines={1}>
                  {a}
                </T>
              </Part>
            );
          })}

          {/* the plan card */}
          <Part
            t={c}
            style={{ position: 'absolute', left: 40, right: 40, top: 230, padding: 16, borderRadius: 22, backgroundColor: p.hero, boxShadow: `0 5px 0 0 ${p.heroEdge}`, gap: 8 }}
            anim={(v) => {
              'worklet';
              const curve = EASE.in;
              return {
                opacity: kf(v, L, [[66, 1], [68, 0]]),
                transform: [{ translateX: kf(v, L, [[54, 0], [66, 110]], curve) }, { translateY: kf(v, L, [[54, 0], [66, -230]], curve) }, { rotate: `${kf(v, L, [[54, 0], [66, 18]], curve)}deg` }, { scale: kf(v, L, [[54, 1], [66, 0.12], [68, 0.1]], curve) }],
              };
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <ArtIcon name="study-plan" size={40} />
              <T size={17} w="900" color="#ffffff">
                {t('mo.setup.plan')}
              </T>
            </View>
            {rows.slice(0, 3).map((row, i) => {
              const at = 17 + 8 * i;
              return (
                <Part
                  key={i}
                  t={c}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                  anim={(v) => {
                    'worklet';
                    return { opacity: kf(v, L, [[at, 0], [at + 3, 1]], EASE.out), transform: [{ translateX: kf(v, L, [[at, -10], [at + 3, 0]], EASE.out) }] };
                  }}
                >
                  <ArtIcon name="ui-done" size={20} />
                  <T size={14} w="800" color="#ffffff" numberOfLines={1} style={{ flexShrink: 1 }}>
                    {row}
                  </T>
                </Part>
              );
            })}
            <View style={{ height: 8, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.2)', overflow: 'hidden' }}>
              <Part
                t={c}
                style={{ height: 8, borderRadius: 999, backgroundColor: K.gold }}
                anim={(v) => {
                  'worklet';
                  return { width: `${100 * kf(v, L, [[30, 0], [40, 1]], EASE.cubic)}%` };
                }}
              />
            </View>
            <Part
              t={c}
              style={{ position: 'absolute', right: -14, top: -18, width: 56, height: 56, borderRadius: 999, backgroundColor: K.gold, borderWidth: 4, borderColor: '#FFDF7A', boxShadow: `0 4px 0 0 ${K.goldEdge}`, alignItems: 'center', justifyContent: 'center' }}
              anim={(v) => {
                'worklet';
                return {
                  opacity: kf(v, L, [[40, 0], [45, 1]]),
                  transform: [
                    { translateY: kf(v, L, [[40, -90], [45, 0]], EASE.back) },
                    { rotate: `${kf(v, L, [[40, -30], [45, 4], [48, 0]], EASE.back)}deg` },
                    { scaleX: kf(v, L, [[40, 2.2], [45, 1.15], [48, 1]], EASE.back) },
                    { scaleY: kf(v, L, [[40, 2.2], [45, 0.85], [48, 1]], EASE.back) },
                  ],
                };
              }}
            >
              <ArtIcon name="ui-done" size={32} />
            </Part>
          </Part>

          <View style={{ position: 'absolute', left: 18, right: 18, top: 300, alignItems: 'center', gap: 10 }}>
            <Part
              t={c}
              anim={(v) => {
                'worklet';
                return { opacity: kf(v, L, [[62, 0], [68, 1]]), transform: [{ translateY: kf(v, L, [[62, 40], [68, -8], [72, 0]], EASE.back) }, { scale: kf(v, L, [[62, 0.6], [68, 1.06], [72, 1]], EASE.back) }] };
              }}
            >
              <Image source={images.celebrate} contentFit="contain" style={{ width: 130, height: 130 }} accessibilityLabel={t('mo.setup.ollie')} />
            </Part>
            <Part
              t={c}
              style={{ paddingVertical: 8, paddingHorizontal: 16, borderRadius: 999, backgroundColor: K.mint, boxShadow: `0 3px 0 0 ${K.mintEdge}` }}
              anim={(v) => {
                'worklet';
                return { opacity: kf(v, L, [[66, 0], [71, 1]]), transform: [{ scale: kf(v, L, [[66, 0.5], [71, 1.1], [74, 1]], EASE.back) }] };
              }}
            >
              <T size={15} w="900" color="#052e16">
                {t('mo.setup.ready')}
              </T>
            </Part>
          </View>
        </>
      )}
    </MomentOverlay>
  );
}
