import { View } from 'react-native';
import { interpolateColor } from 'react-native-reanimated';

import { K, T, kp } from '@/components/kit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { GameIcon } from '@/components/ui/GameIcon';
import { useT } from '@/i18n';

import { EASE, MomentOverlay, Part, bez, kf } from './kit';

const L = 4800;

/** The three stars' flights (canvas `offset-path`s) and their sizes and delays. */
const STARS = [
  { size: 28, delay: 0, p: [195, 300, 260, 230, 330, 160, 330, 92] },
  { size: 22, delay: 120, p: [195, 300, 150, 220, 250, 120, 330, 92] },
  { size: 18, delay: 240, p: [195, 300, 300, 290, 360, 200, 330, 92] },
] as const;

/**
 * Lesson finished (canvas "BoshPlus app animations", board 1): the open book bounces and snaps shut, a gold seal stamps its
 * cover with a ring, three stars arc up to the next stage on the path, which turns green, and the XP earned rises in.
 */
export function LessonDoneMoment({ title, xp, onDone }: { title: string; xp: number | null; onDone: () => void }) {
  const t = useT();
  const p = kp();
  return (
    <MomentOverlay length={L} onDone={onDone} label={t('mo.lesson.title')}>
      {(c) => (
        <>
          {/* the path, with the next stage's dot top right */}
          <View style={{ position: 'absolute', left: 230, top: 70, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 22, height: 22, borderRadius: 999, backgroundColor: K.mint }} />
            <View style={{ width: 30, height: 4, borderRadius: 4, backgroundColor: p.line }} />
            <Part
              t={c}
              style={{ width: 44, height: 44, borderRadius: 999, boxShadow: `0 4px 0 0 ${p.tintEdge}` }}
              anim={(v) => {
                'worklet';
                const g = kf(v, L, [[57, 0], [61, 1]]);
                return {
                  backgroundColor: interpolateColor(g, [0, 1], [p.track, K.mint]),
                  transform: [{ scale: kf(v, L, [[57, 1], [61, 1.35], [66, 1]], EASE.back) }],
                };
              }}
            />
          </View>

          {/* the book that shuts */}
          <Part
            t={c}
            style={{ position: 'absolute', left: 125, top: 130, width: 140, height: 140, alignItems: 'center', justifyContent: 'center' }}
            anim={(v) => {
              'worklet';
              return {
                transform: [
                  { rotate: `${kf(v, L, [[4, 0], [8, -3], [12, 0]], EASE.back)}deg` },
                  { scaleX: kf(v, L, [[4, 1], [8, 1.06], [12, 1], [16, 0.55], [19, 1.08], [22, 1]], EASE.back) },
                  { scaleY: kf(v, L, [[4, 1], [8, 1.06], [12, 1], [16, 1.05], [19, 0.92], [22, 1]], EASE.back) },
                ],
              };
            }}
          >
            <ArtIcon name="quest-lesson" size={140} />
            <Part
              t={c}
              style={{ position: 'absolute', left: 22, right: 22, top: 30, height: 6, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.7)' }}
              anim={(v) => {
                'worklet';
                return { opacity: kf(v, L, [[14, 1], [17, 0]]) };
              }}
            />
          </Part>

          {/* the ring the stamp sends out */}
          <Part
            t={c}
            style={{ position: 'absolute', left: 140, top: 175, width: 110, height: 110, borderRadius: 999, borderWidth: 5, borderColor: K.gold }}
            anim={(v) => {
              'worklet';
              return { opacity: kf(v, L, [[30, 0], [32, 0.9], [48, 0]], EASE.out), transform: [{ scale: kf(v, L, [[30, 0.4], [48, 2.4]], EASE.out) }] };
            }}
          />

          {/* the gold seal */}
          <Part
            t={c}
            style={{ position: 'absolute', left: 159, top: 194, width: 72, height: 72, borderRadius: 999, backgroundColor: K.gold, borderWidth: 5, borderColor: '#FFDF7A', boxShadow: `0 5px 0 0 ${K.goldEdge}`, alignItems: 'center', justifyContent: 'center' }}
            anim={(v) => {
              'worklet';
              return {
                opacity: kf(v, L, [[24, 0], [31, 1]]),
                transform: [
                  { translateY: kf(v, L, [[24, -120], [31, 0], [35, -4], [39, 0]], EASE.back) },
                  { rotate: `${kf(v, L, [[24, -30], [31, 4], [39, 0]], EASE.back)}deg` },
                  { scaleX: kf(v, L, [[24, 2.4], [31, 1.18], [35, 0.95], [39, 1]], EASE.back) },
                  { scaleY: kf(v, L, [[24, 2.4], [31, 0.82], [35, 1.06], [39, 1]], EASE.back) },
                ],
              };
            }}
          >
            <ArtIcon name="ui-done" size={42} />
          </Part>

          {/* three stars arc up to the next stage */}
          {STARS.map((s, i) => (
            <Part
              key={i}
              t={c}
              style={{ position: 'absolute', left: 0, top: 0, width: s.size, height: s.size }}
              anim={(v0) => {
                'worklet';
                const v = v0 - s.delay;
                const d = kf(v, L, [[38, 0], [60, 1]], EASE.inOut);
                return {
                  opacity: kf(v, L, [[38, 0], [41, 1], [56, 1], [60, 0]]),
                  transform: [{ translateX: bez(d, s.p[0], s.p[2], s.p[4], s.p[6]) - s.size / 2 }, { translateY: bez(d, s.p[1], s.p[3], s.p[5], s.p[7]) - s.size / 2 }, { scale: kf(v, L, [[38, 0.4], [41, 1], [56, 1.1], [60, 0.3]]) }],
                };
              }}
            >
              <ArtIcon name="ui-star" size={s.size} />
            </Part>
          ))}

          <View style={{ position: 'absolute', left: 18, right: 18, top: 330, alignItems: 'center', gap: 8 }}>
            <T size={24} lh={30} w="900" center>
              {t('mo.lesson.title')}
            </T>
            <T size={14} lh={20} color={p.sub} center numberOfLines={2}>
              {title}
            </T>
            {xp !== null ? (
              <Part
                t={c}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingLeft: 6, paddingRight: 12, borderRadius: 999, backgroundColor: K.xp }}
                anim={(v) => {
                  'worklet';
                  return { opacity: kf(v, L, [[60, 0], [66, 1]]), transform: [{ translateY: kf(v, L, [[60, 16], [66, -4], [72, 0]], EASE.back) }, { scale: kf(v, L, [[60, 0.8], [66, 1.06], [72, 1]], EASE.back) }] };
                }}
              >
                <GameIcon name="bolt" size={20} />
                <T size={15} w="900" color="#6f5400">{`+${xp} XP`}</T>
              </Part>
            ) : null}
          </View>
        </>
      )}
    </MomentOverlay>
  );
}
