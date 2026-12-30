import { View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import type { Run } from '@/components/invite/run';
import { SubjectPic } from '@/components/exam-centre/ExamParts';
import { Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { EASE, kf } from '@/components/moments/kit';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { useT } from '@/i18n';
import { fullDate } from '@/lib/plain-date';
import { deskOf, hour, subjectName } from '@/mock/rules';
import type { MockDay, MockPaper, MockSeat } from '@/mock/types';
import type { Language } from '@/store/settings';

/** The room fills, the student's desk lights up, the ticket prints, the stamp lands: 5.2 seconds, once. */
export const SEAT_MS = 5200;
const WAVES = 8;

/** Fifty desks seen from above; the student's own one is gold. */
export function SeatRoom({ seat, width, avatar, run }: { seat: MockSeat; width: number; avatar: string | null; run: Run }) {
  const t = useT();
  const { room, desk, index } = deskOf(seat.seat);
  const step = (width - 28) / 10;
  const w = step * 0.75;
  const spot = (i: number) => ({ x: 14 + (i % 10) * step, y: 50 + Math.floor(i / 10) * 24 });
  // The others sit down in a few waves, in desk order.
  const others = seat.takenSeats.filter((i) => i !== index);
  const size = Math.max(1, Math.ceil(others.length / WAVES));
  const waves = Array.from({ length: Math.ceil(others.length / size) }, (_, i) => others.slice(i * size, (i + 1) * size));
  const me = spot(index);
  const gold = useAnimatedStyle(() => ({ opacity: kf(run.t.value, SEAT_MS, [[28, 0], [32, 1]]) }));
  const glow = useAnimatedStyle(() => ({ opacity: kf(run.t.value, SEAT_MS, [[42, 0], [43, 1], [62, 0]]), transform: [{ scale: kf(run.t.value, SEAT_MS, [[42, 0.8], [62, 1.8]], EASE.out) }] }));
  const land = useAnimatedStyle(() => {
    const v = run.t.value;
    return { opacity: kf(v, SEAT_MS, [[30, 0], [34, 1]]), transform: [{ translateY: kf(v, SEAT_MS, [[30, -90], [40, 0], [46, -5], [50, 0]], EASE.inOut) }, { scaleX: kf(v, SEAT_MS, [[39, 1], [42, 1.14], [47, 1]]) }, { scaleY: kf(v, SEAT_MS, [[39, 1], [42, 0.84], [47, 1]]) }] };
  });
  return (
    <View accessible accessibilityLabel={`${t('mock.roomDesk', { room, desk })}. ${t('mock.taken', { n: seat.roomTaken })}`} style={{ height: 178, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#4a2bd1' }}>
      <Row between gap={8} style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        <T size={18} lh={24} w="900" color="#ffffff">
          {t('mock.roomDesk', { room, desk })}
        </T>
        <T size={14} lh={20} w="800" color="#ffffff" numberOfLines={1} style={{ flexShrink: 1 }}>
          {t('mock.taken', { n: seat.roomTaken })}
        </T>
      </Row>
      {Array.from({ length: 50 }, (_, i) => (
        <View key={i} style={{ position: 'absolute', left: spot(i).x, top: spot(i).y, width: w, height: 15, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.2)' }} />
      ))}
      {waves.map((list, i) => (
        <Wave key={i} i={i} run={run} spots={list.map(spot)} w={w} />
      ))}
      <Animated.View style={[{ position: 'absolute', left: me.x, top: me.y, width: w, height: 15, borderRadius: 5, backgroundColor: '#FFC93C' }, gold]} />
      <Animated.View style={[{ position: 'absolute', left: me.x - 6, top: me.y - 6, width: w + 12, height: 27, borderRadius: 9, borderWidth: 3, borderColor: '#FFC93C' }, glow]} />
      <Animated.View style={[{ position: 'absolute', left: me.x + w / 2 - 20, top: me.y - 22, borderRadius: 20, borderWidth: 3, borderColor: '#FFC93C', transformOrigin: 'bottom' }, land]}>
        <StudentAvatar id={avatar} size={34} />
      </Animated.View>
    </View>
  );
}

function Wave({ i, run, spots, w }: { i: number; run: Run; spots: { x: number; y: number }[]; w: number }) {
  const at = 6 + i * 2.6;
  const style = useAnimatedStyle(() => ({ opacity: kf(run.t.value, SEAT_MS, [[at, 0], [at + 3, 1]]) }));
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }, style]}>
      {spots.map((p) => (
        <View key={`${p.x}-${p.y}`} style={{ position: 'absolute', left: p.x, top: p.y, width: w, height: 15, borderRadius: 5, backgroundColor: '#a68bff' }} />
      ))}
    </Animated.View>
  );
}

const BARS = [3, 1, 2, 4, 1, 3, 2, 1, 4, 2, 1, 3, 1, 2, 4, 1, 2, 3, 1, 4];

/** The ticket comes out of its slot in five pulls, then is stamped. */
export function Ticket({ day, papers, seat, name, avatar, language, run }: { day: MockDay; papers: MockPaper[]; seat: number; name: string; avatar: string | null; language: Language; run: Run }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const line = { borderTopWidth: 2, borderStyle: 'dashed' as const, borderColor: s.bigLip };
  const full = 84 + papers.length * 46 + 70;
  const print = useAnimatedStyle(() => ({ transform: [{ translateY: full * kf(run.t.value, SEAT_MS, [[46, -1], [50.5, -0.83], [53, -0.83], [58, -0.6], [60, -0.6], [66, -0.35], [68, -0.35], [75, -0.1], [77, -0.1], [81, 0.01], [83, 0], [89, 0], [91, 0.015], [93, 0]]) }] }));
  const stamp = useAnimatedStyle(() => {
    const v = run.t.value;
    return { opacity: kf(v, SEAT_MS, [[85, 0], [88, 1]]), transform: [{ rotate: `${kf(v, SEAT_MS, [[85, -24], [89, -10]])}deg` }, { scale: kf(v, SEAT_MS, [[85, 2.8], [89, 0.9], [92, 1]], EASE.in) }] };
  });
  return (
    <View>
      <View style={{ marginHorizontal: -8, height: 16, borderRadius: 9, backgroundColor: '#2f1a99', zIndex: 2, justifyContent: 'center', paddingHorizontal: 16 }}>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: '#14093f' }} />
      </View>
      <View style={{ marginTop: -7, marginHorizontal: 8, overflow: 'hidden', paddingBottom: 6 }}>
        <Animated.View style={[{ backgroundColor: p.card, borderBottomLeftRadius: 20, borderBottomRightRadius: 20, boxShadow: `0 5px 0 0 ${s.bigLip}`, paddingTop: 20, paddingHorizontal: 16, paddingBottom: 14 }, print]}>
          <Row gap={12}>
            <StudentAvatar id={avatar} size={50} />
            <View style={{ flex: 1, minWidth: 0 }}>
              {name ? (
                <T size={19} lh={24} w="900" numberOfLines={1}>
                  {name}
                </T>
              ) : null}
              <T size={14} lh={19} w="700" color={p.sub}>
                {`${fullDate(day.day, language)} ${day.day.slice(0, 4)}`}
              </T>
            </View>
          </Row>
          <View style={[{ marginTop: 12, paddingTop: 2 }, line]}>
            {papers.map((x, i) => (
              <Row key={x.id} gap={10} style={{ height: 46, borderTopWidth: i ? 1 : 0, borderTopColor: s.line }}>
                <SubjectPic subjectId={x.subjectId} name={x.subject} size={32} />
                <T size={16} lh={21} w="900" numberOfLines={1} style={{ flex: 1 }}>
                  {subjectName(x, language)}
                </T>
                <T size={16} lh={21} w="800" style={{ fontVariant: ['tabular-nums'] }}>
                  {hour(x.startsAt)}
                </T>
              </Row>
            ))}
          </View>
          <Row between style={[{ marginTop: 6, paddingTop: 12 }, line]}>
            <Row gap={2}>
              {BARS.map((w, i) => (
                <View key={i} style={{ width: ((w + (seat >> (i % 8))) % 4) + 1, height: 28, backgroundColor: p.text }} />
              ))}
            </Row>
            <T size={18} lh={24} w="900">
              {t('mock.seatNo', { n: seat })}
            </T>
          </Row>
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', right: 14, top: 58, paddingVertical: 4, paddingHorizontal: 12, borderWidth: 4, borderColor: s.doneInk, borderRadius: 12, backgroundColor: p.card }, stamp]}>
            <T size={20} lh={26} w="900" color={s.doneInk} maxFontSizeMultiplier={1}>
              {t('mock.booked')}
            </T>
          </Animated.View>
        </Animated.View>
      </View>
    </View>
  );
}
