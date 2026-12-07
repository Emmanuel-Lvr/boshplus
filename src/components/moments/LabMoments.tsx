import { Image } from 'expo-image';
import { View } from 'react-native';

import { images } from '@/assets';
import { K, T, kp } from '@/components/kit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { GameIcon } from '@/components/ui/GameIcon';
import { useT } from '@/i18n';

import { EASE, MomentOverlay, Part, Rays, kf } from './kit';

/** A badge as the moments draw it: its medal (or none) and its name. */
export interface MomentBadge {
  title: string;
  art: number | undefined;
}

function Medal({ badge, size }: { badge: MomentBadge | null; size: number }) {
  if (badge?.art) return <Image source={badge.art} contentFit="contain" style={{ width: size, height: size }} accessible={false} />;
  return <GameIcon name="emoji_events" size={size * 0.75} />;
}

const LC = 5200;
/** Coins and stars that spray out of the chest: [dx, dy, size, star]. */
const SPRAY = [
  { x: -120, y: -90, s: 22, star: false },
  { x: 110, y: -110, s: 19, star: false },
  { x: -60, y: -150, s: 20, star: true },
  { x: 70, y: -160, s: 18, star: true },
  { x: 140, y: -30, s: 17, star: false },
] as const;

/**
 * Study Lab chest (canvas "BoshPlus app animations", board 5): Ollie's chest rattles twice, then bursts with light; coins and
 * stars spray out and the XP pops in. When the chest also brought a badge, it spins up out of the chest and flies into the badge
 * shelf at the top.
 */
export function ChestMoment({ xp, badge, previous, onDone }: { xp: number; badge: MomentBadge | null; previous: MomentBadge | null; onDone: () => void }) {
  const t = useT();
  const p = kp();
  const L = LC;
  return (
    <MomentOverlay length={L} onDone={onDone} label={t('mo.chest.a11y', { xp })}>
      {(c) => (
        <>
          {badge ? (
            // the badge shelf
            <View style={{ position: 'absolute', left: 18, right: 18, top: 56, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 18, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${p.line}` }}>
              <T size={14} w="900" style={{ flex: 1 }}>
                {t('mo.chest.shelf')}
              </T>
              {previous ? <Medal badge={previous} size={40} /> : null}
              <Part
                t={c}
                style={{ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}
                anim={(v) => {
                  'worklet';
                  const g = kf(v, L, [[63, 0], [66, 1]]);
                  return { backgroundColor: g > 0.5 ? p.goldBg : p.halo, transform: [{ scale: kf(v, L, [[63, 1], [66, 1.12], [70, 1]], EASE.back) }] };
                }}
              >
                <Part
                  t={c}
                  anim={(v) => {
                    'worklet';
                    return { opacity: kf(v, L, [[63, 0], [67, 1]]), transform: [{ scale: kf(v, L, [[63, 0.4], [67, 1]], EASE.back) }] };
                  }}
                >
                  <Medal badge={badge} size={40} />
                </Part>
              </Part>
            </View>
          ) : null}

          <Part
            t={c}
            style={{ position: 'absolute', left: 35, top: 130, width: 320, height: 320 }}
            anim={(v) => {
              'worklet';
              return { opacity: kf(v, L, [[27, 0], [34, 1], [70, 1], [80, 0]], EASE.out), transform: [{ scale: kf(v, L, [[27, 0.3], [34, 1], [70, 1], [80, 1.1]], EASE.out) }, { rotate: `${kf(v, L, [[27, 0], [34, 30], [70, 110], [80, 130]], EASE.out)}deg` }] };
            }}
          >
            <Rays size={320} id="mo-chest-rays" />
          </Part>

          <Part
            t={c}
            style={{ position: 'absolute', left: 105, top: 220, width: 180, height: 180, transformOrigin: '50% 100%' }}
            anim={(v) => {
              'worklet';
              return {
                transform: [
                  { rotate: `${kf(v, L, [[6, 0], [8, -6], [10, 6], [12, 0], [18, 0], [20, -8], [22, 8], [24, -4], [26, 0]], EASE.out)}deg` },
                  { scaleX: kf(v, L, [[18, 1], [20, 1.03], [22, 1.05], [24, 1], [26, 1.12], [29, 0.96], [32, 1]], EASE.out) },
                  { scaleY: kf(v, L, [[18, 1], [20, 1.03], [22, 1.05], [24, 1], [26, 0.9], [29, 1.06], [32, 1]], EASE.out) },
                ],
              };
            }}
          >
            <Image source={images.chest} contentFit="contain" style={{ width: 180, height: 180 }} accessibilityLabel={t('mo.chest.ollie')} />
          </Part>

          {badge ? (
            <Part
              t={c}
              style={{ position: 'absolute', left: 147, top: 260, width: 96, height: 96 }}
              anim={(v) => {
                'worklet';
                const fly = kf(v, L, [[54, 0], [64, 1]], EASE.inOut);
                return {
                  opacity: kf(v, L, [[31, 0], [42, 1], [54, 1], [64, 0]]),
                  transform: [
                    { perspective: 400 },
                    { translateX: 143 * fly },
                    { translateY: kf(v, L, [[31, 40], [42, -110], [48, -100]], EASE.inOut) - 120 * fly },
                    { rotateY: `${kf(v, L, [[31, 0], [42, 540], [48, 720]], EASE.inOut)}deg` },
                    { scale: kf(v, L, [[31, 0.3], [42, 1.2], [48, 1], [54, 1], [64, 0.3]], EASE.inOut) },
                  ],
                };
              }}
            >
              <Medal badge={badge} size={96} />
            </Part>
          ) : null}

          <View style={{ position: 'absolute', left: 195, top: 290, width: 0, height: 0 }}>
            {SPRAY.map((b, i) => (
              <Part
                key={i}
                t={c}
                style={{ position: 'absolute', left: -b.s / 2, top: -b.s / 2 }}
                anim={(v) => {
                  'worklet';
                  const d = kf(v, L, [[29, 0], [48, 1]], EASE.soft);
                  return { opacity: kf(v, L, [[29, 0], [32, 1], [48, 0]]), transform: [{ translateX: b.x * d }, { translateY: b.y * d }, { rotate: `${200 * d}deg` }, { scale: 0.4 + 0.6 * d }] };
                }}
              >
                {b.star ? <ArtIcon name="ui-star" size={b.s} /> : <GameIcon name="bolt" size={b.s} />}
              </Part>
            ))}
          </View>

          <View style={{ position: 'absolute', left: 18, right: 18, top: 410, alignItems: 'center', gap: 8 }}>
            <T size={20} w="900" center>
              {badge ? badge.title : t('mo.chest.title')}
            </T>
            <Part
              t={c}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingLeft: 6, paddingRight: 12, borderRadius: 999, backgroundColor: K.xp }}
              anim={(v) => {
                'worklet';
                return { opacity: kf(v, L, [[48, 0], [53, 1]]), transform: [{ translateY: kf(v, L, [[48, 14], [53, -3], [57, 0]], EASE.back) }, { scale: kf(v, L, [[48, 0.8], [53, 1.08], [57, 1]], EASE.back) }] };
              }}
            >
              <GameIcon name="bolt" size={18} />
              <T size={15} w="900" color="#6f5400">{`+${xp} XP`}</T>
            </Part>
          </View>
        </>
      )}
    </MomentOverlay>
  );
}

const LB = 4800;
const SPARKS = [
  { a: 0, c: K.gold },
  { a: 72, c: K.orange },
  { a: 144, c: K.mint },
  { a: 216, c: K.blue },
  { a: 288, c: '#FF5C9E' },
] as const;

/**
 * A badge lands on the shelf (canvas "BoshPlus app animations", board 6): the empty slot glows, the new badge drops in
 * spinning and lands with a squash, a gold ring and sparks burst, a shine runs across it and its name slides up with "NEW".
 * Either side: the badge earned before it and the next one still to earn.
 */
export function BadgeMoment({ badge, previous, next, onDone }: { badge: MomentBadge; previous: MomentBadge | null; next: { title: string; art: number | undefined } | null; onDone: () => void }) {
  const t = useT();
  const p = kp();
  const L = LB;
  return (
    <MomentOverlay length={L} onDone={onDone} label={t('mo.badge.a11y', { title: badge.title })}>
      {(c) => (
        <View style={{ position: 'absolute', left: 18, right: 18, top: 170, padding: 16, borderRadius: 22, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${p.line}`, gap: 14 }}>
          <T size={17} w="900">
            {t('mo.badge.title')}
          </T>
          <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
            <View style={{ width: 100, alignItems: 'center', gap: 4 }}>
              {previous ? (
                <>
                  <View style={{ width: 84, height: 84, alignItems: 'center', justifyContent: 'center' }}>
                    <Medal badge={previous} size={76} />
                  </View>
                  <T size={12} w="800" color={p.sub} center numberOfLines={2}>
                    {previous.title}
                  </T>
                </>
              ) : null}
            </View>

            <View style={{ width: 110, alignItems: 'center', gap: 4 }}>
              <Part
                t={c}
                style={{ width: 84, height: 84, borderRadius: 999, backgroundColor: p.halo, alignItems: 'center', justifyContent: 'center' }}
                anim={() => {
                  'worklet';
                  return {};
                }}
              >
                <Part
                  t={c}
                  style={{ position: 'absolute', width: 84, height: 84, borderRadius: 999, borderWidth: 2, borderColor: p.field }}
                  anim={(v) => {
                    'worklet';
                    return { opacity: kf(v, L, [[6, 1], [10, 0]]) };
                  }}
                />
                <Part
                  t={c}
                  style={{ position: 'absolute', width: 84, height: 84, borderRadius: 999, borderWidth: 2, borderColor: K.gold, boxShadow: '0 0 18px 4px rgba(255,201,60,0.5)' }}
                  anim={(v) => {
                    'worklet';
                    return { opacity: kf(v, L, [[6, 0], [10, 1], [14, 1], [30, 0]], EASE.out) };
                  }}
                />
                <Part
                  t={c}
                  style={{ position: 'absolute', width: 84, height: 84, borderRadius: 999, borderWidth: 4, borderColor: K.gold }}
                  anim={(v) => {
                    'worklet';
                    return { opacity: kf(v, L, [[32, 0], [34, 1], [48, 0]], EASE.out), transform: [{ scale: kf(v, L, [[32, 0.5], [48, 2.2]], EASE.out) }] };
                  }}
                />
                <View style={{ position: 'absolute', left: 42, top: 42, width: 0, height: 0 }}>
                  {SPARKS.map((s, i) => (
                    <Part
                      key={i}
                      t={c}
                      style={{ position: 'absolute', left: -3.5, top: -7, width: 7, height: 14, borderRadius: 3, backgroundColor: s.c }}
                      anim={(v) => {
                        'worklet';
                        return { opacity: kf(v, L, [[33, 0], [35, 1], [50, 0]]), transform: [{ rotate: `${s.a}deg` }, { translateY: kf(v, L, [[33, 0], [50, -70]], EASE.soft) }] };
                      }}
                    />
                  ))}
                </View>
                <Part
                  t={c}
                  style={{ width: 80, height: 80, borderRadius: 999, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}
                  anim={(v) => {
                    'worklet';
                    return {
                      opacity: kf(v, L, [[14, 0], [18, 1]]),
                      transform: [
                        { perspective: 400 },
                        { translateY: kf(v, L, [[14, -260], [30, 0], [33, 4], [36, 0]], EASE.inOut) },
                        { rotateY: `${kf(v, L, [[14, 0], [30, 720]], EASE.inOut)}deg` },
                        { scaleX: kf(v, L, [[14, 1.4], [30, 1], [33, 1.15], [36, 1]], EASE.inOut) },
                        { scaleY: kf(v, L, [[14, 1.4], [30, 1], [33, 0.85], [36, 1]], EASE.inOut) },
                      ],
                    };
                  }}
                >
                  <Medal badge={badge} size={80} />
                  <Part
                    t={c}
                    style={{ position: 'absolute', left: 0, top: -10, bottom: -10, width: 22, backgroundColor: 'rgba(255,255,255,0.65)' }}
                    anim={(v) => {
                      'worklet';
                      return { transform: [{ translateX: kf(v, L, [[40, -90], [52, 110]], EASE.inOut) }, { skewX: '-20deg' }] };
                    }}
                  />
                </Part>
              </Part>
              <Part
                t={c}
                style={{ paddingVertical: 2, paddingHorizontal: 8, borderRadius: 999, backgroundColor: p.goldBg }}
                anim={(v) => {
                  'worklet';
                  return { opacity: kf(v, L, [[40, 0], [46, 1]]), transform: [{ translateY: kf(v, L, [[40, 12], [46, -3], [50, 0]], EASE.back) }] };
                }}
              >
                <T size={12} w="900" color={p.goldInk} center numberOfLines={2}>
                  {t('mo.badge.new', { title: badge.title })}
                </T>
              </Part>
            </View>

            <View style={{ width: 100, alignItems: 'center', gap: 4 }}>
              {next ? (
                <>
                  <View style={{ width: 84, height: 84, borderRadius: 999, backgroundColor: p.halo, boxShadow: `inset 0 0 0 2px ${p.field}`, alignItems: 'center', justifyContent: 'center' }}>
                    {next.art ? <Image source={next.art} contentFit="contain" style={{ width: 60, height: 60, opacity: 0.7 }} accessible={false} /> : <ArtIcon name="ui-lock" size={40} style={{ opacity: 0.7 }} />}
                  </View>
                  <T size={12} w="800" color={p.mute} center>
                    {t('mo.badge.locked')}
                  </T>
                </>
              ) : null}
            </View>
          </View>
        </View>
      )}
    </MomentOverlay>
  );
}
