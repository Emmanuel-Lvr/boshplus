import { Image } from 'expo-image';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Rect, Stop as SvgStop } from 'react-native-svg';

import { images } from '@/assets';
import { T, kp } from '@/components/kit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { premiumPerks } from '@/data/premium';
import { useT } from '@/i18n';
import { usePremium, usePremiumStore } from '@/premium/store';
import { useAppMoments } from '@/store/appMoments';

import { EASE, MomentOverlay, Part, kf, useMayPlay } from './kit';

const L = 5600;

/**
 * Premium unlocked (canvas "BoshPlus app animations", board 7): a gold key slides into the padlock and turns, the lock bursts
 * open with light, Premium Ollie rises and what the student now has ticks in, taken from the Premium page's own list.
 */
export function PremiumUnlockMoment({ onDone }: { onDone: () => void }) {
  const t = useT();
  const p = kp();
  return (
    <MomentOverlay length={L} onDone={onDone} label={t('mo.premium.on')}>
      {(c) => (
        <>
          <Part
            t={c}
            style={{ position: 'absolute', left: 55, top: 50, width: 280, height: 280 }}
            anim={(v) => {
              'worklet';
              return { opacity: kf(v, L, [[36, 0], [42, 1], [56, 0]], EASE.out), transform: [{ scale: kf(v, L, [[36, 0.2], [42, 1], [56, 1.6]], EASE.out) }] };
            }}
          >
            <Svg width={280} height={280}>
              <Defs>
                <RadialGradient id="mo-premium-burst" cx="50%" cy="50%" r="50%">
                  <SvgStop offset="0" stopColor="#FFDF7A" stopOpacity={0.95} />
                  <SvgStop offset="0.35" stopColor="#FFC93C" stopOpacity={0.5} />
                  <SvgStop offset="0.7" stopColor="#FFC93C" stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Circle cx={140} cy={140} r={140} fill="url(#mo-premium-burst)" />
            </Svg>
          </Part>

          {/* the shut padlock, then the open one */}
          <Part
            t={c}
            style={{ position: 'absolute', left: 135, top: 130 }}
            anim={(v) => {
              'worklet';
              return { opacity: kf(v, L, [[38, 1], [40, 0]], EASE.out), transform: [{ scale: kf(v, L, [[34, 1], [36, 1.15], [38, 0.9], [40, 0.8]], EASE.out) }, { rotate: `${kf(v, L, [[34, 0], [36, -6], [38, 4], [40, 0]], EASE.out)}deg` }] };
            }}
          >
            <ArtIcon name="ui-lock" size={120} />
          </Part>
          <Part
            t={c}
            style={{ position: 'absolute', left: 135, top: 130 }}
            anim={(v) => {
              'worklet';
              return {
                opacity: kf(v, L, [[37, 0], [40, 1], [44, 1], [50, 0]]),
                transform: [{ translateY: kf(v, L, [[44, 0], [50, 120]], EASE.back) }, { rotate: `${kf(v, L, [[44, 0], [50, 20]], EASE.back)}deg` }, { scale: kf(v, L, [[37, 0.8], [40, 1.2], [44, 1], [50, 0.9]], EASE.back) }],
              };
            }}
          >
            <ArtIcon name="icon-unlocked" size={120} />
          </Part>

          {/* the gold key */}
          <Part
            t={c}
            style={{ position: 'absolute', left: 85, top: 190, width: 110, height: 40, transformOrigin: '85% 50%' }}
            anim={(v) => {
              'worklet';
              return {
                opacity: kf(v, L, [[6, 0], [14, 1], [42, 1], [50, 0]]),
                transform: [
                  { translateX: kf(v, L, [[6, -170], [20, -40], [26, -14], [42, -14], [50, -30]], EASE.inOut) },
                  { translateY: kf(v, L, [[6, 40], [20, 0], [42, 0], [50, 120]], EASE.inOut) },
                  { rotate: `${kf(v, L, [[6, -30], [20, 0], [26, 0], [34, 90], [42, 90], [50, 160]], EASE.inOut)}deg` },
                ],
              };
            }}
          >
            <Svg width={110} height={40} viewBox="0 0 110 40">
              <Circle cx={20} cy={20} r={16} fill="#FFC93C" stroke="#DDA312" strokeWidth={4} />
              <Circle cx={20} cy={20} r={6} fill={p.bg} />
              <Rect x={34} y={15} width={70} height={10} rx={4} fill="#FFC93C" stroke="#DDA312" strokeWidth={3} />
              <Rect x={78} y={22} width={8} height={12} rx={2} fill="#FFC93C" stroke="#DDA312" strokeWidth={3} />
              <Rect x={92} y={22} width={8} height={9} rx={2} fill="#FFC93C" stroke="#DDA312" strokeWidth={3} />
            </Svg>
          </Part>

          <Part
            t={c}
            style={{ position: 'absolute', left: 115, top: 100 }}
            anim={(v) => {
              'worklet';
              return { opacity: kf(v, L, [[44, 0], [52, 1]]), transform: [{ translateY: kf(v, L, [[44, 60], [52, -8], [56, 0]], EASE.back) }, { scale: kf(v, L, [[44, 0.6], [52, 1.08], [56, 1]], EASE.back) }] };
            }}
          >
            <Image source={images.premium} contentFit="contain" style={{ width: 160, height: 160 }} accessibilityLabel={t('mo.premium.ollie')} />
          </Part>

          <View style={{ position: 'absolute', left: 18, right: 18, top: 300, alignItems: 'center', gap: 12 }}>
            <Part
              t={c}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 999, backgroundColor: p.hero, boxShadow: `0 4px 0 0 ${p.heroEdge}` }}
              anim={(v) => {
                'worklet';
                return { opacity: kf(v, L, [[54, 0], [58, 1]]), transform: [{ scale: kf(v, L, [[54, 0.5], [58, 1.1], [61, 1]], EASE.back) }] };
              }}
            >
              <ArtIcon name="ui-sparkles" size={22} />
              <T size={16} w="900" color="#ffffff">
                {t('mo.premium.on')}
              </T>
            </Part>
            <View style={{ gap: 8 }}>
              {premiumPerks.map((perk, i) => (
                <Part
                  key={perk.title}
                  t={c}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
                  anim={(v) => {
                    'worklet';
                    const at = 58 + 4 * i;
                    return { opacity: kf(v, L, [[at, 0], [at + 4, 1]], EASE.out), transform: [{ translateX: kf(v, L, [[at, -14], [at + 4, 0]], EASE.out) }] };
                  }}
                >
                  <ArtIcon name="ui-done" size={24} />
                  <T size={15} w="800" style={{ flexShrink: 1 }}>
                    {t(perk.title)}
                  </T>
                </Part>
              ))}
            </View>
          </View>
        </>
      )}
    </MomentOverlay>
  );
}

const subscribeHydration = (cb: () => void) => {
  const a = usePremiumStore.persist.onFinishHydration(cb);
  const b = useAppMoments.persist.onFinishHydration(cb);
  return () => {
    a();
    b();
  };
};
const bothHydrated = () => usePremiumStore.persist.hasHydrated() && useAppMoments.persist.hasHydrated();

/**
 * Plays the Premium unlock once, when the server's answer turns Premium on while the app is open (never for Premium that was
 * already on when the app started, and never just from a tap on a button). Losing Premium lets the next one play again.
 */
export function PremiumMomentHost() {
  const premium = usePremium();
  const ready = useSyncExternalStore(subscribeHydration, bothHydrated, bothHydrated);
  const mayPlay = useMayPlay();
  const before = useRef<boolean | null>(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!ready) return;
    const was = before.current;
    before.current = premium;
    const moments = useAppMoments.getState();
    if (!premium) {
      if (moments.premiumCelebrated) moments.setPremiumCelebrated(false);
      return;
    }
    if (was !== false || moments.premiumCelebrated) return;
    moments.setPremiumCelebrated(true);
    if (!mayPlay) return;
    const id = setTimeout(() => setShow(true), 300);
    return () => clearTimeout(id);
  }, [ready, premium, mayPlay]);
  return show ? <PremiumUnlockMoment onDone={() => setShow(false)} /> : null;
}
