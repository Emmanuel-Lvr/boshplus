import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { images } from '@/assets';
import { Bob, K, KCard, Ms, Pop, Pulse, T, kp } from '@/components/kit';
import type { QuestStep } from '@/data/learn';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';

/** How far each stop sits from the middle of the path, in the design's 390 px frame. The path winds through these in turn. */
const OFFSETS = [0, 67, 95, 45, -25, -85, -95, -45];
/** The lesson the student is up to always takes this turn of the winding, so Ollie fits on its left and its name on its right. */
const NOW_PHASE = 3;
const NODE = 72;
const NOW = 88;

export interface QuestStop {
  step: QuestStep;
  size: number;
  left: number;
  top: number;
  cx: number;
  cy: number;
  /** Which side the name goes on. The current lesson's is always on the right. */
  side: 'left' | 'right';
}

export interface QuestLayout {
  stops: QuestStop[];
  /** Top of the boss card, or null when there is none. */
  bossTop: number | null;
  height: number;
  /** Centre of the current lesson's circle from the top of the path, or null when it is not on this path. */
  currentY: number | null;
}

/** Places every stop of the path. Nothing is measured: the same steps and width always give the same picture. */
export function layoutQuest(steps: QuestStep[], width: number, boss: boolean): QuestLayout {
  const scale = Math.min(width / 390, 1.15);
  const nowAt = steps.findIndex((s) => s.kind === 'now');
  const phase = nowAt >= 0 ? (((NOW_PHASE - nowAt) % OFFSETS.length) + OFFSETS.length) % OFFSETS.length : 0;
  // A path that opens on the current lesson leaves room above it for the Start pill.
  let top = steps[0]?.kind === 'now' ? 64 : 24;
  const stops = steps.map((step, i): QuestStop => {
    const size = step.kind === 'now' ? NOW : NODE;
    if (i > 0) top += steps[i - 1].kind === 'now' ? 124 : step.kind === 'now' ? 112 : 104;
    const offset = OFFSETS[(phase + i) % OFFSETS.length];
    const cx = width / 2 + offset * scale;
    return { step, size, left: cx - size / 2, top, cx, cy: top + size / 2, side: step.kind === 'now' || offset < 0 ? 'right' : 'left' };
  });
  const last = stops[stops.length - 1];
  const end = last ? last.top + last.size : 24;
  const bossTop = boss ? end + 34 : null;
  const now = stops.find((s) => s.step.kind === 'now');
  return { stops, bossTop, height: bossTop !== null ? bossTop + 124 : end + 24, currentY: now ? now.cy : null };
}

/** A smooth line through the stops: each stretch leaves and arrives vertically. */
const curve = (pts: { x: number; y: number }[]) =>
  pts.reduce((d, p, i) => {
    if (i === 0) return `M ${p.x} ${p.y}`;
    const prev = pts[i - 1];
    const mid = (prev.y + p.y) / 2;
    return `${d} C ${prev.x} ${mid}, ${p.x} ${mid}, ${p.x} ${p.y}`;
  }, '');

interface Look {
  bg: string;
  lip: string;
  ink: string;
  icon: string;
  iconSize: number;
  fill: boolean;
  depth: number;
}

function lookOf(step: QuestStep): Look {
  const p = kp();
  const shut = { bg: p.track, lip: p.line, ink: p.mute, fill: false, iconSize: 28, depth: 6 };
  const done = { bg: K.mint, lip: K.mintEdge, ink: '#052e16', icon: 'check', iconSize: 32, fill: true, depth: 6 };
  switch (step.kind) {
    case 'done':
      return done;
    case 'now':
      return { bg: K.blue, lip: K.blueEdge, ink: '#ffffff', icon: 'play_arrow', iconSize: 40, fill: true, depth: 7 };
    case 'chest':
      return { bg: K.gold, lip: K.goldEdge, ink: K.ink, icon: 'redeem', iconSize: 32, fill: true, depth: 6 };
    case 'locked':
      return { ...shut, icon: 'lock' };
    case 'open':
      // Readable now, but not where the student is up to: a soft blue ring, not the bright "now" stop.
      return { bg: p.tint, lip: K.blueEdge, ink: p.primary, icon: 'menu_book', iconSize: 28, fill: false, depth: 6 };
    case 'test':
      if (step.state === 'passed') return done;
      if (step.state === 'open') return { bg: K.blue, lip: K.blueEdge, ink: '#ffffff', icon: 'quiz', iconSize: 32, fill: true, depth: 6 };
      return { ...shut, icon: 'quiz' };
  }
}

/** One round stop on the path. It sinks onto its lip while pressed. */
function Stop({ stop, label, onPress }: { stop: QuestStop; label: string; onPress: () => void }) {
  const look = lookOf(stop.step);
  const now = stop.step.kind === 'now';
  return (
    <View style={{ position: 'absolute', left: stop.left, top: stop.top, width: stop.size, height: stop.size }}>
      {now ? <Pulse size={stop.size} /> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}>
        {({ pressed }) => (
          <View
            style={[
              { width: stop.size, height: stop.size, borderRadius: 999, backgroundColor: look.bg, alignItems: 'center', justifyContent: 'center' },
              pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 ${look.depth}px 0 0 ${look.lip}` },
            ]}
          >
            <Ms name={look.icon} size={look.iconSize} color={look.ink} fill={look.fill} />
          </View>
        )}
      </Pressable>
    </View>
  );
}

/** The two lines beside a stop: its name and what state it is in. */
function Label({ stop, width, title, note, noteColor, muted, fresh }: { stop: QuestStop; width: number; title: string; note: string; noteColor: string; muted?: boolean; fresh?: string }) {
  const p = kp();
  const now = stop.step.kind === 'now';
  const right = stop.side === 'right';
  const left = right ? stop.left + (now ? 100 : 84) : Math.max(4, stop.left - 9 - 150);
  const w = right ? Math.min(now ? 200 : 150, width - left - (now ? 4 : 8)) : stop.left - 9 - left;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left, top: stop.top, width: w, height: NODE, justifyContent: 'center', gap: 2, alignItems: right ? 'flex-start' : 'flex-end' }}>
      <T k="lbl" color={muted ? p.mute : p.text} numberOfLines={now ? 3 : 2} style={{ textAlign: right ? 'left' : 'right' }}>
        {title}
      </T>
      <View style={{ flexDirection: right ? 'row' : 'row-reverse', alignItems: 'center', gap: 6 }}>
        {/* A lesson that arrived since the student last looked (src/lessons/downloads.ts). */}
        {fresh ? (
          <View style={{ paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999, backgroundColor: K.gold }}>
            <T k="tag" color={K.ink} numberOfLines={1}>
              {fresh}
            </T>
          </View>
        ) : null}
        <T k="tag" color={noteColor} numberOfLines={1} style={{ textAlign: right ? 'left' : 'right', flexShrink: 1 }}>
          {note}
        </T>
      </View>
    </View>
  );
}

export interface QuestPathProps {
  layout: QuestLayout;
  width: number;
  onStep: (step: QuestStep) => void;
  /** The boss card's unit test, when one unit is shown. */
  boss?: Extract<QuestStep, { kind: 'test' }> | null;
  /** Lessons that arrived since the student last looked: they carry a NEW tag. */
  newIds?: ReadonlySet<string>;
}

/**
 * The Learn tab's quest path: round stops joined by a dotted trail, with Ollie reading beside the lesson the student is up
 * to, a reward chest after it, the unit test, and the boss stage card at the end.
 */
export function QuestPath({ layout, width, onStep, boss, newIds }: QuestPathProps) {
  const t = useT();
  const p = kp();
  const { stops, bossTop, height } = layout;
  const trail = stops.map((s) => ({ x: s.cx, y: s.cy }));
  if (bossTop !== null) trail.push({ x: width / 2, y: bossTop + 44 });
  const now = stops.find((s) => s.step.kind === 'now');

  return (
    <View accessibilityLabel={t('lx.a11yPath')} style={{ width, height, alignSelf: 'center' }}>
      <Svg pointerEvents="none" width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }}>
        {trail.length > 1 ? <Path d={curve(trail)} fill="none" stroke={p.field} strokeWidth={8} strokeLinecap="round" strokeDasharray="2 18" /> : null}
      </Svg>

      {now && now.step.kind === 'now' ? (
        <>
          <Bob style={{ position: 'absolute', left: 14, top: now.top - 18 }}>
            <Image source={images.reading} contentFit="contain" style={{ width: 104, height: 108 }} accessibilityLabel={t('lx.ollieReading')} accessibilityIgnoresInvertColors />
          </Bob>
          <Pop style={{ position: 'absolute', left: now.left + 30, top: now.top - 40 }}>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height: 36, paddingHorizontal: 12, borderRadius: 999, backgroundColor: K.gold, justifyContent: 'center', boxShadow: `0 3px 0 0 ${K.goldEdge}` }}>
              <T k="lbl" size={14} lh={18} color={K.ink} numberOfLines={1}>
                {t('lx.start', { xp: now.step.xp })}
              </T>
            </View>
          </Pop>
        </>
      ) : null}

      {stops.map((stop) => {
        const { step } = stop;
        const press = () => onStep(step);
        switch (step.kind) {
          case 'done':
            return (
              <View key={step.lessonId} style={{ position: 'absolute', left: 0, top: 0 }}>
                <Stop stop={stop} label={t('lx.a11yDone', { n: step.number, title: step.title })} onPress={press} />
                <Label stop={stop} width={width} title={step.title} note={t('lx.done', { xp: step.xp })} noteColor={p.mintInk} />
              </View>
            );
          case 'now':
            return (
              <View key={step.lessonId} style={{ position: 'absolute', left: 0, top: 0 }}>
                <Stop stop={stop} label={t('lx.a11yNow', { n: step.number, title: step.title, min: step.minutes, q: step.questions })} onPress={press} />
                <Label
                  stop={stop}
                  width={width}
                  title={step.title}
                  // A downloaded lesson whose text is not on the phone yet does not know its question count.
                  note={step.questions ? t('lx.nowMeta', { min: step.minutes, q: step.questions }) : t('lx.nowMin', { min: step.minutes })}
                  noteColor={p.sub}
                  fresh={newIds?.has(step.lessonId) ? t('lx.new') : undefined}
                />
              </View>
            );
          case 'chest':
            return (
              <View key="chest" style={{ position: 'absolute', left: 0, top: 0 }}>
                <Stop stop={stop} label={`${t('lx.chest')}. ${t('lx.chestAfter', { n: step.number })}`} onPress={press} />
                <Label stop={stop} width={width} title={t('lx.chest')} note={t('lx.chestAfter', { n: step.number })} noteColor={p.goldInk} />
              </View>
            );
          case 'locked':
            return (
              <View key={step.lessonId} style={{ position: 'absolute', left: 0, top: 0 }}>
                <Stop stop={stop} label={`${t('lx.a11yLocked', { title: step.title })} ${t('lx.lockedAfter', { n: step.number - 1 })}`} onPress={press} />
                <Label stop={stop} width={width} title={step.title} note={step.number > 1 ? t('lx.lockedAfter', { n: step.number - 1 }) : t('lx.locked')} noteColor={p.mute} muted fresh={newIds?.has(step.lessonId) ? t('lx.new') : undefined} />
              </View>
            );
          case 'open':
            return (
              <View key={step.lessonId} style={{ position: 'absolute', left: 0, top: 0 }}>
                <Stop stop={stop} label={t('lx.a11yOpen', { n: step.number, title: step.title, min: step.minutes })} onPress={press} />
                <Label stop={stop} width={width} title={step.title} note={t('lx.openNote', { min: step.minutes })} noteColor={p.primary} fresh={newIds?.has(step.lessonId) ? t('lx.new') : undefined} />
              </View>
            );
          case 'test': {
            const shut = step.state === 'locked';
            const said = t('lx.a11yTest', { n: step.questions });
            return (
              <View key={`test-${step.unitId}`} style={{ position: 'absolute', left: 0, top: 0 }}>
                <Stop stop={stop} label={shut ? t('lx.a11yLocked', { title: said }) : said} onPress={press} />
                <Label
                  stop={stop}
                  width={width}
                  title={t('lx.unitTest')}
                  note={step.state === 'passed' ? t('lx.passed') : t('lx.questions', { n: step.questions })}
                  noteColor={shut ? p.mute : step.state === 'passed' ? p.mintInk : p.primary}
                  muted={shut}
                />
              </View>
            );
          }
        }
      })}

      {bossTop !== null && boss ? (
        <View style={{ position: 'absolute', left: 16, right: 16, top: bossTop }}>
          <KCard
            onPress={() => {
              if (boss.state === 'locked') haptic.warning();
              onStep(boss);
            }}
            accessibilityLabel={`${t('lx.bossTag')}. ${t('lx.bossTitle')}. ${t(boss.state === 'locked' ? 'lx.bossLocked' : boss.state === 'open' ? 'lx.bossOpen' : 'lx.bossPassed', { n: boss.lessons })}`}
            style={{ borderStyle: 'dashed', flexDirection: 'row', alignItems: 'center', gap: 12 }}
          >
            <Image source={images.boss} contentFit="contain" style={{ width: 84, height: 84 }} accessibilityIgnoresInvertColors />
            <View style={{ flex: 1, gap: 4 }}>
              <T k="tag" color={p.violetInk}>
                {t('lx.bossTag')}
              </T>
              <T k="h3">{t('lx.bossTitle')}</T>
              <T k="sm" color={p.sub}>
                {t(boss.state === 'locked' ? 'lx.bossLocked' : boss.state === 'open' ? 'lx.bossOpen' : 'lx.bossPassed', { n: boss.lessons })}
              </T>
            </View>
            {boss.state === 'locked' ? <Ms name="lock" color={p.mute} /> : boss.state === 'open' ? <Ms name="arrow_forward" color={p.primary} /> : <Ms name="check_circle" color={K.mint} fill />}
          </KCard>
        </View>
      ) : null}
    </View>
  );
}
