import { Image } from 'expo-image';
import { View } from 'react-native';
import { interpolateColor } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { images } from '@/assets';
import { K, T, kp } from '@/components/kit';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';

import { EASE, MomentOverlay, Part, StepRoll, bez, kf } from './kit';

/*
 * The second row of the canvas "BoshPlus more app moments" (boards 7–11). Like the others they play once, use only real
 * data, skip on a tap and are skipped under Reduce Motion.
 */

/* ------------------------------------------------------------------ 7 · saved for offline */

const LO = 5600;
/** The plane's loop into the phone: two cubic curves (the canvas path's `S` written out). */
const LOOP = [
  [120, 200, 40, 280, 340, 260, 300, 380],
  [300, 380, 260, 500, 260, 420, 296, 452],
] as const;

function planeAt(f: number) {
  'worklet';
  const seg = f < 0.5 ? LOOP[0] : LOOP[1];
  const u = f < 0.5 ? f * 2 : (f - 0.5) * 2;
  return { x: bez(u, seg[0], seg[2], seg[4], seg[6]), y: bez(u, seg[1], seg[3], seg[5], seg[7]) };
}

/**
 * Saved for offline (board 7): the save button fills, a page lifts off and folds into a paper plane, which loops down into the
 * phone; the phone bumps and shows "Offline ready", and the button turns into "Saved on this phone".
 */
export function SavedOfflineMoment({ title, meta, art, onDone }: { title: string; meta: string; art: ArtName; onDone: () => void }) {
  const t = useT();
  const p = kp();
  const L = LO;
  return (
    <MomentOverlay length={L} onDone={onDone} label={t('mo.offline.a11y', { title })}>
      {(c) => (
        <>
          <View style={{ position: 'absolute', left: 18, right: 18, top: 56, padding: 16, borderRadius: 20, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${p.line}`, gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <ArtIcon name={art} size={56} />
              <View style={{ flex: 1 }}>
                <T size={16} w="900" numberOfLines={2}>
                  {title}
                </T>
                <T size={13} w="800" color={p.sub} numberOfLines={1}>
                  {meta}
                </T>
              </View>
            </View>
            <Part
              t={c}
              style={{ height: 46, borderRadius: 14, backgroundColor: '#8C9BFF', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}
              anim={(v) => {
                'worklet';
                return { transform: [{ translateY: kf(v, L, [[6, 0], [8, 4], [10, 0]]) }] };
              }}
            >
              <Part
                t={c}
                style={{ position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: K.blue }}
                anim={(v) => {
                  'worklet';
                  return { width: `${100 * kf(v, L, [[10, 0], [24, 1]], EASE.inOut)}%` };
                }}
              />
              <T size={15} w="900" color="#ffffff">
                {t('mo.offline.save')}
              </T>
              <Part
                t={c}
                style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: K.mint, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                anim={(v) => {
                  'worklet';
                  return { opacity: kf(v, L, [[54, 0], [58, 1]]), transform: [{ scale: kf(v, L, [[54, 0.7], [58, 1.08], [60, 1]], EASE.back) }] };
                }}
              >
                <Svg width={18} height={18} viewBox="0 0 24 24">
                  <Path d="M5 12l5 5 9-10" fill="none" stroke="#052e16" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
                <T size={15} w="900" color="#052e16">
                  {t('mo.offline.saved')}
                </T>
              </Part>
            </Part>
            {/* the page that lifts off */}
            <Part
              t={c}
              style={{ position: 'absolute', left: 90, top: 30, width: 70, height: 90, borderRadius: 6, backgroundColor: '#ffffff', borderWidth: 2, borderColor: p.line, boxShadow: '0 6px 14px -4px rgba(25,25,48,0.35)' }}
              anim={(v) => {
                'worklet';
                return {
                  opacity: kf(v, L, [[24, 0], [26, 1], [29, 1], [31, 0]]),
                  transform: [{ translateY: kf(v, L, [[24, 0], [26, -40], [29, -50]], EASE.inOut) }, { rotate: '-6deg' }, { scaleX: kf(v, L, [[26, 1], [29, 0.6], [31, 0.3]]) }, { scaleY: kf(v, L, [[26, 1], [29, 0.4], [31, 0.2]]) }],
                };
              }}
            />
          </View>

          {/* the paper plane */}
          <Part
            t={c}
            style={{ position: 'absolute', left: 0, top: 0, width: 44, height: 34 }}
            anim={(v) => {
              'worklet';
              const f = kf(v, L, [[30, 0], [50, 1]], EASE.inOut);
              const a = planeAt(f);
              const b = planeAt(Math.min(1, f + 0.02));
              const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
              return { opacity: kf(v, L, [[29, 0], [32, 1], [50, 1], [52, 0]]), transform: [{ translateX: a.x - 22 }, { translateY: a.y - 17 }, { rotate: `${angle}deg` }, { scale: kf(v, L, [[29, 0.4], [32, 1], [50, 0.7]]) }] };
            }}
          >
            <Svg width={44} height={34} viewBox="0 0 44 34">
              <Path d="M 2 16 L 42 2 L 28 32 L 20 20 Z" fill="#ffffff" stroke={K.blue} strokeWidth={2.5} strokeLinejoin="round" />
              <Path d="M 20 20 L 42 2" fill="none" stroke={K.blue} strokeWidth={2} />
              <Path d="M 20 20 L 22 30 L 28 32" fill="#C3C7FF" stroke={K.blue} strokeWidth={2} strokeLinejoin="round" />
            </Svg>
          </Part>
          <Part
            t={c}
            style={{ position: 'absolute', left: 0, top: 0 }}
            anim={(v) => {
              'worklet';
              return { opacity: kf(v, L, [[32, 0], [40, 0.9], [52, 0.9], [62, 0]]) };
            }}
          >
            <Svg width={390} height={560}>
              <Path d="M 120 200 C 40 280 340 260 300 380 C 260 500 260 420 296 452" fill="none" stroke={K.violet} strokeWidth={3} strokeLinecap="round" strokeDasharray="6 10" />
            </Svg>
          </Part>

          {/* the phone */}
          <Part
            t={c}
            style={{ position: 'absolute', left: 250, top: 386, width: 92, height: 140, borderRadius: 20, backgroundColor: '#14142B', padding: 7 }}
            anim={(v) => {
              'worklet';
              return { transform: [{ scale: kf(v, L, [[51, 1], [54, 1.1], [57, 0.97], [60, 1]], EASE.back) }, { rotate: `${kf(v, L, [[51, 0], [54, -4], [57, 2], [60, 0]], EASE.back)}deg` }] };
            }}
          >
            <Part
              t={c}
              style={{ flex: 1, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 4 }}
              anim={(v) => {
                'worklet';
                return { backgroundColor: interpolateColor(kf(v, L, [[51, 0], [54, 1]]), [0, 1], [p.track, p.mintBg]) };
              }}
            >
              <Part
                t={c}
                style={{ alignItems: 'center', gap: 4 }}
                anim={(v) => {
                  'worklet';
                  return { opacity: kf(v, L, [[52, 0], [56, 1]]), transform: [{ scale: kf(v, L, [[52, 0.3], [56, 1.2], [59, 1]], EASE.back) }] };
                }}
              >
                <ArtIcon name="icon-offline-ready" size={50} />
                <T size={10} w="900" color={p.mintInk} center>
                  {t('mo.offline.ready')}
                </T>
              </Part>
            </Part>
          </Part>
        </>
      )}
    </MomentOverlay>
  );
}

/* ------------------------------------------------------------------ 8 · Practical Lab colour change */

const LL = 5600;
const DROP_AT = [10, 18, 26] as const;

/**
 * Practical Lab (board 8): three drops of the reagent fall into the tube, each with a ripple, the new colour swirls down the
 * liquid as the tube gives a shake, and the result card shows the change. It never says what the change means: recording and
 * concluding are the student's marks.
 */
export function PracticalMoment({ title, reagent, from, to, onDone }: { title: string; reagent: string; from: string; to: string; onDone: () => void }) {
  const t = useT();
  const p = kp();
  const L = LL;
  return (
    <MomentOverlay length={L} onDone={onDone} label={t('mo.lab.a11y', { reagent })}>
      {(c) => (
        <>
          <View style={{ position: 'absolute', left: 18, right: 18, top: 48, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <ArtIcon name="chemistry" size={36} />
            <T size={15} w="900" numberOfLines={2} style={{ flex: 1 }}>
              {t('mo.lab.add', { reagent })}
            </T>
          </View>

          {/* the dropper */}
          <View style={{ position: 'absolute', left: 179, top: 92, width: 32, height: 90 }}>
            <Part
              t={c}
              style={{ position: 'absolute', left: 4, top: 0, width: 24, height: 30, borderTopLeftRadius: 12, borderTopRightRadius: 12, borderBottomLeftRadius: 6, borderBottomRightRadius: 6, backgroundColor: '#FF5C9E', transformOrigin: '50% 100%' }}
              anim={(v) => {
                'worklet';
                return { transform: [{ scaleY: kf(v, L, [[8, 1], [10, 0.7], [12, 1], [16, 1], [18, 0.7], [20, 1], [24, 1], [26, 0.7], [28, 1]]) }] };
              }}
            />
            <View style={{ position: 'absolute', left: 11, top: 28, width: 10, height: 56, borderBottomLeftRadius: 5, borderBottomRightRadius: 5, backgroundColor: 'rgba(195,199,255,0.9)', borderWidth: 2, borderColor: '#8F98FF' }} />
          </View>
          {DROP_AT.map((at, i) => (
            <Part
              key={`d${i}`}
              t={c}
              style={{ position: 'absolute', left: 190, top: 180, width: 10, height: 12, borderRadius: 6, backgroundColor: to }}
              anim={(v) => {
                'worklet';
                return { opacity: kf(v, L, [[at, 0], [at + 1, 1], [at + 5, 1], [at + 6, 0]]), transform: [{ translateY: kf(v, L, [[at + 1, 0], [at + 5, 90]], EASE.in) }] };
              }}
            />
          ))}

          {/* the tube in its rack */}
          <Part
            t={c}
            style={{ position: 'absolute', left: 160, top: 200, width: 70, height: 190, transformOrigin: '50% 100%' }}
            anim={(v) => {
              'worklet';
              return { transform: [{ rotate: `${kf(v, L, [[34, 0], [36, -5], [38, 5], [40, -3], [42, 0]], EASE.inOut)}deg` }] };
            }}
          >
            <View style={{ position: 'absolute', left: 0, top: 0, width: 70, height: 190, borderWidth: 5, borderTopWidth: 0, borderColor: p.tintEdge, borderBottomLeftRadius: 35, borderBottomRightRadius: 35, backgroundColor: 'rgba(255,255,255,0.7)', overflow: 'hidden' }}>
              <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 120, backgroundColor: from, overflow: 'hidden' }}>
                <Part
                  t={c}
                  style={{ position: 'absolute', left: 0, right: 0, top: 0, backgroundColor: to }}
                  anim={(v) => {
                    'worklet';
                    return { height: 130 * kf(v, L, [[28, 0], [44, 1]], EASE.inOut) };
                  }}
                />
              </View>
              <View style={{ position: 'absolute', left: 10, top: 20, width: 8, height: 120, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.6)' }} />
            </View>
            <View style={{ position: 'absolute', left: -6, top: -6, width: 82, height: 10, borderRadius: 6, backgroundColor: p.tintEdge }} />
          </Part>
          {DROP_AT.map((at, i) => (
            <Part
              key={`r${i}`}
              t={c}
              style={{ position: 'absolute', left: 173, top: 266, width: 44, height: 12, borderRadius: 999, borderWidth: 2, borderColor: to }}
              anim={(v) => {
                'worklet';
                return { opacity: kf(v, L, [[at + 5, 0], [at + 6, 0.9], [at + 11, 0]], EASE.out), transform: [{ scale: kf(v, L, [[at + 5, 0.3], [at + 11, 1.8]], EASE.out) }] };
              }}
            />
          ))}
          <View style={{ position: 'absolute', left: 110, top: 330, width: 170, height: 26, borderRadius: 8, backgroundColor: p.hero, boxShadow: `0 4px 0 0 ${p.heroEdge}` }} />
          <View style={{ position: 'absolute', left: 122, top: 356, width: 12, height: 40, backgroundColor: p.hero }} />
          <View style={{ position: 'absolute', left: 256, top: 356, width: 12, height: 40, backgroundColor: p.hero }} />

          <Part
            t={c}
            style={{ position: 'absolute', left: 18, right: 18, top: 404, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${p.line}`, flexDirection: 'row', alignItems: 'center', gap: 12 }}
            anim={(v) => {
              'worklet';
              return { opacity: kf(v, L, [[46, 0], [52, 1]]), transform: [{ translateY: kf(v, L, [[46, -40], [52, 6], [56, 0]], EASE.back) }] };
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: from, borderWidth: 1, borderColor: p.line }} />
              <T size={16} w="900" color={p.sub}>
                →
              </T>
              <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: to, borderWidth: 1, borderColor: p.line }} />
            </View>
            <View style={{ flex: 1 }}>
              <T size={15} w="900" numberOfLines={1}>
                {title}
              </T>
              <T size={13} w="800" color={p.sub}>
                {t('mo.lab.record')}
              </T>
            </View>
          </Part>
          <Part
            t={c}
            style={{ position: 'absolute', left: 6, top: 250 }}
            anim={(v) => {
              'worklet';
              return { opacity: kf(v, L, [[52, 0], [58, 1]]), transform: [{ translateX: kf(v, L, [[52, -60], [58, 6], [62, 0]], EASE.back) }, { rotate: `${kf(v, L, [[52, -12], [58, 3], [62, 0]], EASE.back)}deg` }] };
            }}
          >
            <Image source={images.labCheer} contentFit="contain" style={{ width: 110, height: 110 }} accessible={false} />
          </Part>
        </>
      )}
    </MomentOverlay>
  );
}

/* ------------------------------------------------------------------ 9 · avatar picked */

const LA = 5200;

/**
 * Avatar picked (board 9): the chosen picture jumps out of the row and drops into the player card as it swings in, a gold ring
 * bursts and the picture's name unrolls on a ribbon.
 */
export function AvatarPickedMoment({ chosen, others, meta, onDone }: { chosen: { id: string; label: string }; others: { id: string; label: string }[]; meta: string; onDone: () => void }) {
  const t = useT();
  const p = kp();
  const L = LA;
  // The chosen picture starts at the right of the row (centre 285, 135) and lands in the card's frame (centre 108, 338).
  return (
    <MomentOverlay length={L} onDone={onDone} label={t('mo.avatar.a11y', { name: chosen.label })}>
      {(c) => (
        <>
          <T size={18} w="900" style={{ position: 'absolute', left: 18, top: 48 }}>
            {t('mo.avatar.title')}
          </T>

          <Part
            t={c}
            style={{ position: 'absolute', left: 30, right: 30, top: 250, height: 180, borderRadius: 24, backgroundColor: p.hero, boxShadow: `0 6px 0 0 ${p.heroEdge}`, overflow: 'hidden', transformOrigin: '0% 50%' }}
            anim={(v) => {
              'worklet';
              return { opacity: kf(v, L, [[16, 0], [26, 1]]), transform: [{ perspective: 800 }, { rotateY: `${kf(v, L, [[16, -90], [26, 10], [29, 0]], EASE.back)}deg` }] };
            }}
          >
            <T size={11} w="900" color={K.gold} style={{ position: 'absolute', left: 20, top: 14, letterSpacing: 1 }}>
              {t('mo.avatar.card').toUpperCase()}
            </T>
            <View style={{ position: 'absolute', left: 26, top: 36, width: 104, height: 104, borderRadius: 999, borderWidth: 4, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.35)' }} />
            <View style={{ position: 'absolute', left: 146, top: 52, right: 12, gap: 8, alignItems: 'flex-start' }}>
              <Part
                t={c}
                style={{ paddingVertical: 6, paddingHorizontal: 16, borderRadius: 8, backgroundColor: K.gold, boxShadow: `0 3px 0 0 ${K.goldEdge}`, overflow: 'hidden', maxWidth: '100%' }}
                anim={(v) => {
                  'worklet';
                  return { opacity: kf(v, L, [[34, 0], [35, 1]]), transform: [{ scaleX: kf(v, L, [[34, 0.05], [44, 1]], EASE.cubic) }], transformOrigin: '0% 50%' };
                }}
              >
                <T size={18} w="900" color={K.ink} numberOfLines={1}>
                  {chosen.label}
                </T>
              </Part>
              <Part
                t={c}
                anim={(v) => {
                  'worklet';
                  return { opacity: kf(v, L, [[40, 0], [46, 1]]), transform: [{ translateY: kf(v, L, [[40, 8], [46, 0]], EASE.out) }] };
                }}
              >
                <T size={13} w="800" color={p.heroSub} numberOfLines={2}>
                  {meta}
                </T>
              </Part>
            </View>
            <Part
              t={c}
              style={{ position: 'absolute', right: 18, top: 18 }}
              anim={(v) => {
                'worklet';
                return { opacity: kf(v, L, [[38, 0], [43, 1], [50, 0]]), transform: [{ scale: kf(v, L, [[38, 0.2], [43, 1.2], [50, 0.6]], EASE.back) }, { rotate: `${kf(v, L, [[38, 0], [50, 40]])}deg` }] };
              }}
            >
              <ArtIcon name="ui-sparkles" size={34} />
            </Part>
          </Part>
          <Part
            t={c}
            style={{ position: 'absolute', left: 52, top: 282, width: 112, height: 112, borderRadius: 999, borderWidth: 5, borderColor: K.gold }}
            anim={(v) => {
              'worklet';
              return { opacity: kf(v, L, [[30, 0], [32, 1], [42, 0]], EASE.out), transform: [{ scale: kf(v, L, [[30, 0.7], [42, 1.8]], EASE.out) }] };
            }}
          />

          <View style={{ position: 'absolute', left: 18, right: 18, top: 90, height: 120 }}>
            {others.slice(0, 2).map((o, i) => (
              <Part
                key={o.id}
                t={c}
                style={{ position: 'absolute', left: 12 + 105 * i, top: 0, alignItems: 'center', gap: 6 }}
                anim={(v) => {
                  'worklet';
                  return { opacity: kf(v, L, [[12, 1], [20, 0.35]]), transform: [{ scale: kf(v, L, [[12, 1], [20, 0.84]], EASE.out) }] };
                }}
              >
                <View style={{ borderRadius: 999, borderWidth: 3, borderColor: '#ffffff', boxShadow: `0 4px 0 0 ${p.line}` }}>
                  <StudentAvatar id={o.id} size={84} />
                </View>
                <T size={12} w="800" color={p.sub} numberOfLines={1}>
                  {o.label}
                </T>
              </Part>
            ))}
            <Part
              t={c}
              style={{ position: 'absolute', left: 222, top: 0 }}
              anim={(v) => {
                'worklet';
                return {
                  transform: [
                    { translateX: kf(v, L, [[14, 0], [30, -177], [34, -177]], EASE.inOut) },
                    { translateY: kf(v, L, [[8, 0], [14, -14], [30, 200], [32, 204], [34, 200]], EASE.inOut) },
                    { scale: kf(v, L, [[8, 1], [10, 0.92], [14, 1.06], [30, 1.12], [32, 1.16], [34, 1.11]], EASE.inOut) },
                  ],
                };
              }}
            >
              <View style={{ borderRadius: 999, borderWidth: 3, borderColor: K.blue, boxShadow: `0 4px 0 0 ${K.blueEdge}` }}>
                <StudentAvatar id={chosen.id} size={84} />
              </View>
            </Part>
          </View>
        </>
      )}
    </MomentOverlay>
  );
}

/* ------------------------------------------------------------------ 10 · inbox cleared */

export interface AlertLine {
  art: ArtName | null;
  title: string;
  detail: string;
}

const LI = 5200;
const FOLD_AT = [12, 20, 28] as const;

/**
 * Inbox cleared (board 10): each unread alert folds up and flies into the bell as its count drops, the bell rings once, its
 * badge pops away and "All caught up" rises in.
 */
export function InboxClearedMoment({ items, count, onDone }: { items: AlertLine[]; count: number; onDone: () => void }) {
  const t = useT();
  const p = kp();
  const L = LI;
  const shown = items.slice(0, 3);
  // The badge counts down with each alert that flies in; any beyond the three shown go with the last one.
  const values = [count, ...shown.map((_, i) => (i === shown.length - 1 ? 0 : Math.max(0, count - i - 1)))];
  const rollAt = shown.map((_, i) => FOLD_AT[i] + 9);
  // A small knock as each alert lands, then one proper ring.
  const bellStops: [number, number][] = [...shown.flatMap((_, i): [number, number][] => [[FOLD_AT[i] + 9, 0], [FOLD_AT[i] + 10, -10], [FOLD_AT[i] + 11, 0]]), [40, 0], [41, -22], [43, 18], [45, -12], [47, 6], [49, 0]];
  return (
    <MomentOverlay length={L} onDone={onDone} label={t('mo.inbox.caughtUp')}>
      {(c) => (
        <>
          <View style={{ position: 'absolute', left: 18, right: 18, top: 50, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <T size={20} w="900" style={{ flex: 1 }}>
              {t('mo.inbox.title')}
            </T>
            <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: p.card, boxShadow: `0 3px 0 0 ${p.line}`, alignItems: 'center', justifyContent: 'center' }}>
              <Part
                t={c}
                style={{ transformOrigin: '50% 10%' }}
                anim={(v) => {
                  'worklet';
                  return { transform: [{ rotate: `${kf(v, L, bellStops)}deg` }] };
                }}
              >
                <ArtIcon name="icon-bell" size={34} />
              </Part>
              <Part
                t={c}
                style={{ position: 'absolute', right: -6, top: -6, minWidth: 22, height: 22, paddingHorizontal: 5, borderRadius: 999, backgroundColor: K.badge, borderWidth: 2, borderColor: p.bg, alignItems: 'center', justifyContent: 'center' }}
                anim={(v) => {
                  'worklet';
                  return { opacity: kf(v, L, [[43, 1], [47, 0]]), transform: [{ scale: kf(v, L, [[40, 1], [43, 1.3], [47, 0]], EASE.back) }] };
                }}
              >
                <StepRoll t={c} length={L} at={rollAt} height={18} step={2}>
                  {values.map((n, i) => (
                    <T key={i} size={12} lh={18} w="900" color="#ffffff" center>
                      {n > 99 ? '99+' : String(n)}
                    </T>
                  ))}
                </StepRoll>
              </Part>
            </View>
          </View>

          <View style={{ position: 'absolute', left: 18, right: 18, top: 124, gap: 10 }}>
            {shown.map((a, i) => {
              const at = FOLD_AT[i];
              return (
                <Part
                  key={i}
                  t={c}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, backgroundColor: p.card, boxShadow: `0 3px 0 0 ${p.line}`, transformOrigin: '50% 0%' }}
                  anim={(v) => {
                    'worklet';
                    return {
                      opacity: kf(v, L, [[at + 4, 1], [at + 10, 0]], EASE.in),
                      transform: [{ translateX: kf(v, L, [[at + 4, 0], [at + 10, 130]], EASE.in) }, { translateY: kf(v, L, [[at, 0], [at + 4, -6], [at + 10, -120 - 80 * i]], EASE.in) }, { scaleX: kf(v, L, [[at + 4, 1], [at + 10, 0.1]], EASE.in) }, { scaleY: kf(v, L, [[at, 1], [at + 4, 0.4], [at + 10, 0.1]], EASE.in) }],
                    };
                  }}
                >
                  {a.art ? <ArtIcon name={a.art} size={40} /> : <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: p.halo }} />}
                  <View style={{ flex: 1 }}>
                    <T size={14} w="900" numberOfLines={1}>
                      {a.title}
                    </T>
                    <T size={12} w="800" color={p.sub} numberOfLines={1}>
                      {a.detail}
                    </T>
                  </View>
                  <View style={{ width: 10, height: 10, borderRadius: 999, backgroundColor: K.blue }} />
                </Part>
              );
            })}
          </View>

          <Part
            t={c}
            style={{ position: 'absolute', left: 18, right: 18, top: 200, alignItems: 'center', gap: 8 }}
            anim={(v) => {
              'worklet';
              return { opacity: kf(v, L, [[48, 0], [54, 1]]), transform: [{ translateY: kf(v, L, [[48, 24], [54, -4], [58, 0]], EASE.back) }, { scale: kf(v, L, [[48, 0.9], [54, 1.03], [58, 1]], EASE.back) }] };
            }}
          >
            <View style={{ width: 110, height: 110 }}>
              <ArtIcon name="icon-bell" size={110} />
              <ArtIcon name="ui-done" size={46} style={{ position: 'absolute', right: -10, bottom: 0 }} />
            </View>
            <T size={22} w="900">
              {t('mo.inbox.caughtUp')}
            </T>
            <T size={14} lh={20} color={p.sub} center>
              {t('mo.inbox.body')}
            </T>
          </Part>
        </>
      )}
    </MomentOverlay>
  );
}

/* ------------------------------------------------------------------ 11 · flashcard mastered */

const LF = 5600;

/**
 * Flashcard mastered (board 11): its next review is now two months or more away, so the review track lights to its last stop,
 * the card turns gold with a shine and a star, and flies into the Mastered pile, whose count goes up.
 */
export function CardMasteredMoment({ tag, front, back, grade, before, after, onDone }: { tag: string; front: string; back: string; grade: string; before: number; after: number; onDone: () => void }) {
  const t = useT();
  const p = kp();
  const L = LF;
  const stops = [t('mo.card.day1'), t('mo.card.days3'), t('mo.card.week1'), t('mo.card.weeks3'), t('mo.card.months2')];
  return (
    <MomentOverlay length={L} onDone={onDone} label={t('mo.card.a11y')}>
      {(c) => (
        <>
          <View style={{ position: 'absolute', left: 18, top: 48, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <ArtIcon name="review-cards" size={40} />
            <T size={18} w="900">
              {t('mo.card.title')}
            </T>
          </View>

          {/* the Mastered pile */}
          <Part
            t={c}
            style={{ position: 'absolute', left: 214, top: 392, width: 146, height: 76, transformOrigin: '50% 100%' }}
            anim={(v) => {
              'worklet';
              return { transform: [{ scaleX: kf(v, L, [[50, 1], [53, 1.15], [56, 0.97], [59, 1]], EASE.back) }, { scaleY: kf(v, L, [[50, 1], [53, 0.9], [56, 1.04], [59, 1]], EASE.back) }] };
            }}
          >
            <View style={{ position: 'absolute', left: 10, top: 10, width: 120, height: 56, borderRadius: 12, backgroundColor: '#F0A800', transform: [{ rotate: '-6deg' }] }} />
            <View style={{ position: 'absolute', left: 14, top: 6, width: 120, height: 56, borderRadius: 12, backgroundColor: K.gold, transform: [{ rotate: '3deg' }] }} />
            <Part
              t={c}
              style={{ position: 'absolute', left: 12, top: 2, width: 120, height: 56, borderRadius: 12, backgroundColor: '#FFE48A', transform: [{ rotate: '-2deg' }] }}
              anim={(v) => {
                'worklet';
                return { opacity: kf(v, L, [[50, 0], [51, 1]]) };
              }}
            />
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: -14, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4 }}>
              <StepRoll t={c} length={L} at={[56]} height={18} step={6}>
                <T size={13} lh={18} w="900" color={p.goldInk}>
                  {String(before)}
                </T>
                <T size={13} lh={18} w="900" color={p.goldInk}>
                  {String(after)}
                </T>
              </StepRoll>
              <T size={13} w="900" color={p.goldInk}>
                {t('mo.card.mastered')}
              </T>
            </View>
          </Part>

          {/* the card */}
          <Part
            t={c}
            style={{ position: 'absolute', left: 30, right: 30, top: 100, height: 190 }}
            anim={(v) => {
              'worklet';
              return {
                opacity: kf(v, L, [[50, 1], [52, 0]]),
                transform: [{ translateX: kf(v, L, [[38, 0], [42, 0], [50, 110]], EASE.inOut) }, { translateY: kf(v, L, [[38, 0], [42, -16], [50, 250]], EASE.inOut) }, { rotate: `${kf(v, L, [[38, 0], [42, -4], [50, 14]], EASE.inOut)}deg` }, { scale: kf(v, L, [[38, 1], [42, 1.03], [50, 0.26]], EASE.inOut) }],
              };
            }}
          >
            <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 22, backgroundColor: '#ffffff', boxShadow: `0 5px 0 0 ${p.line}`, overflow: 'hidden' }}>
              <Part
                t={c}
                style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: K.gold }}
                anim={(v) => {
                  'worklet';
                  return { height: `${100 * kf(v, L, [[22, 0], [30, 1]], EASE.cubic)}%` };
                }}
              />
              <Part
                t={c}
                style={{ position: 'absolute', left: 0, top: -20, bottom: -20, width: 40, backgroundColor: 'rgba(255,255,255,0.7)' }}
                anim={(v) => {
                  'worklet';
                  return { transform: [{ translateX: kf(v, L, [[26, -120], [34, 380]], EASE.inOut) }, { skewX: '-20deg' }] };
                }}
              />
              <View style={{ padding: 18, gap: 8 }}>
                <T size={11} w="900" color="#5b2ee0" numberOfLines={1} style={{ letterSpacing: 0.6 }}>
                  {tag.toUpperCase()}
                </T>
                <T size={22} lh={28} w="900" color="#191930" numberOfLines={2}>
                  {front}
                </T>
                <T size={14} lh={20} color="#444656" numberOfLines={3}>
                  {back}
                </T>
              </View>
            </View>
            <Part
              t={c}
              style={{ position: 'absolute', right: -12, top: -14, width: 54, height: 54, borderRadius: 999, backgroundColor: p.hero, boxShadow: `0 4px 0 0 ${p.heroEdge}`, alignItems: 'center', justifyContent: 'center' }}
              anim={(v) => {
                'worklet';
                return { opacity: kf(v, L, [[30, 0], [34, 1]]), transform: [{ scale: kf(v, L, [[30, 0.2], [34, 1.25], [37, 1]], EASE.back) }, { rotate: `${kf(v, L, [[30, -40], [34, 10], [37, 0]], EASE.back)}deg` }] };
              }}
            >
              <ArtIcon name="ui-star" size={34} />
            </Part>
          </Part>

          {/* the next-review track */}
          <View style={{ position: 'absolute', left: 30, right: 30, top: 312, gap: 8 }}>
            <T size={13} w="900" color={p.sub}>
              {t('mo.card.next')}
            </T>
            <View style={{ height: 26 }}>
              <View style={{ position: 'absolute', left: 8, right: 8, top: 11, height: 4, borderRadius: 4, backgroundColor: p.track }} />
              <View style={{ position: 'absolute', left: 8, right: 8, top: 11, height: 4 }}>
                <Part
                  t={c}
                  style={{ height: 4, borderRadius: 4, backgroundColor: K.gold }}
                  anim={(v) => {
                    'worklet';
                    return { width: `${100 * kf(v, L, [[12, 0.75], [20, 1]], EASE.back)}%` };
                  }}
                />
              </View>
              <View style={{ position: 'absolute', left: 0, right: 0, top: 4, flexDirection: 'row', justifyContent: 'space-between' }}>
                {[0, 1, 2, 3].map((i) => (
                  <View key={i} style={{ width: 18, height: 18, borderRadius: 999, backgroundColor: K.gold }} />
                ))}
                <Part
                  t={c}
                  style={{ width: 18, height: 18, borderRadius: 999 }}
                  anim={(v) => {
                    'worklet';
                    return { backgroundColor: interpolateColor(kf(v, L, [[19, 0], [21, 1]]), [0, 1], [p.track, K.gold]), transform: [{ scale: kf(v, L, [[19, 1], [21, 1.5], [24, 1]], EASE.back) }] };
                  }}
                />
              </View>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {stops.map((s, i) => (
                <T key={i} size={11} w="800" color={i === 4 ? p.goldInk : p.mute}>
                  {s}
                </T>
              ))}
            </View>
          </View>

          <Part
            t={c}
            style={{ position: 'absolute', left: 30, top: 406, width: 150, height: 48, borderRadius: 14, backgroundColor: K.mint, alignItems: 'center', justifyContent: 'center' }}
            anim={(v) => {
              'worklet';
              return { transform: [{ translateY: kf(v, L, [[6, 0], [8, 4], [12, 0]]) }] };
            }}
          >
            <T size={16} w="900" color="#052e16">
              {grade}
            </T>
          </Part>
        </>
      )}
    </MomentOverlay>
  );
}
