import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Btn, K, Ms, T, kp } from '@/components/kit';
import { UnlockBounce, UnlockCover, UnlockPlay, UnlockTag, usePathUnlock } from '@/components/moments/PathUnlock';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { lessonScoreKey, scorePct, starsFor, type Lesson, type Score } from '@/content';
import type { LessonSection, QuestStep } from '@/data/learn';
import { useT } from '@/i18n';
import type { LessonPlace } from '@/learn/store';
import type { Availability } from '@/lessons/downloads';

/* The Learn path of board "A · Path first": round stops on a dotted trail, the lesson the student is up to with its card
   attached, stars on finished lessons, small Refresh stops where flashcards are due, the boss stage, then the next unit.
   Every stop says in words what its colour and picture show. */

const NODE = 76;
const NOW = 88;
/** How far each stop sits from the middle, in turn; the lesson the student is up to always sits left of the middle. */
const OFFSETS = [0, -58, 0, 58];
const LINK = 40;

/** What the card under the current lesson shows. */
export interface UpNextInfo {
  lesson: Lesson;
  numberInUnit: number;
  inUnit: number;
  sections: LessonSection[];
  where: Availability;
  /** Where the student stopped in this lesson, when they left it part-way. */
  place: LessonPlace | null;
}

export interface LearnPathProps {
  /** Which course this path is (remembers which stop was last "now", for the unlock moment). */
  pathKey?: string;
  steps: QuestStep[];
  width: number;
  scores: Record<string, Score>;
  /** Flashcards due today, by lesson. */
  dueByLesson: Record<string, number>;
  freshIds: ReadonlySet<string>;
  upNext: UpNextInfo | null;
  /** The unit test, when one unit is shown: drawn as the boss stage card. */
  boss: Extract<QuestStep, { kind: 'test' }> | null;
  bossUnitTitle: string | null;
  nextUnit: { number: number; title: string; lessons: number } | null;
  onStep: (step: QuestStep) => void;
  onStart: (lessonId: string, resume: boolean) => void;
  onRestart: (lessonId: string) => void;
  onReview: () => void;
}

/** A dotted S-bend from the stop above to the stop below. */
/** Space kept clear at each end of a link, so no dot sits half under a stop or the card above it. */
const LINK_INSET = 12;
/** About this far between the dots of a link. */
const DOT_GAP = 18;

/** The length of the curve a link draws (the cubic from (x1, 0) to (x2, LINK)), measured along 24 points. */
function linkLength(x1: number, x2: number): number {
  let length = 0;
  let px = x1;
  let py = 0;
  for (let i = 1; i <= 24; i++) {
    const u = i / 24;
    const a = (1 - u) ** 3;
    const b = 3 * (1 - u) ** 2 * u;
    const c = 3 * (1 - u) * u ** 2;
    const d = u ** 3;
    const x = (a + b) * x1 + (c + d) * x2;
    const y = (b + c) * (LINK / 2) + d * LINK;
    length += Math.hypot(x - px, y - py);
    px = x;
    py = y;
  }
  return length;
}

function Link({ width, from, to }: { width: number; from: number; to: number }) {
  const p = kp();
  const x1 = width / 2 + from;
  const x2 = width / 2 + to;
  // Dots spread evenly between the two ends, with clear space at both, whatever the curve's length.
  const span = Math.max(0, linkLength(x1, x2) - LINK_INSET * 2);
  const dots = Math.max(1, Math.round(span / DOT_GAP) + 1);
  const gap = dots > 1 ? span / (dots - 1) : span + LINK * 4;
  return (
    <Svg width={width} height={LINK} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d={`M ${x1} 0 C ${x1} ${LINK / 2}, ${x2} ${LINK / 2}, ${x2} ${LINK}`} fill="none" stroke={p.field} strokeWidth={8} strokeLinecap="round" strokeDasharray={`2 ${Math.max(4, gap - 2)}`} strokeDashoffset={-(LINK_INSET - 1)} />
    </Svg>
  );
}

function Node({ size, bg, lip, label, onPress, children, halo }: { size: number; bg: string; lip: string; label: string; onPress: () => void; children: React.ReactNode; halo?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}>
      {({ pressed }) => (
        <View
          style={[
            { width: size, height: size, borderRadius: 999, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' },
            pressed ? { transform: [{ translateY: 4 }] } : { boxShadow: `0 6px 0 0 ${lip}${halo ? ', 0 0 0 10px rgba(61,90,254,0.14)' : ''}` },
          ]}
        >
          {children}
        </View>
      )}
    </Pressable>
  );
}

function Stars({ n, label }: { n: number; label: string }) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ flexDirection: 'row', gap: 1 }}>
      {[0, 1, 2].map((i) => (
        <ArtIcon key={i} name="ui-star" size={18} style={i < n ? undefined : { opacity: 0.25 }} />
      ))}
    </View>
  );
}

function NewTag({ label }: { label: string }) {
  return (
    <View style={{ alignSelf: 'flex-start', paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999, backgroundColor: K.gold }}>
      <T k="tag" color={K.ink}>
        {label}
      </T>
    </View>
  );
}

/** One row of the path: the stop at its place, its name on the free side, and (for a finished lesson) a Refresh stop opposite. */
function Row({ width, offset, size, node, side, children, extra }: { width: number; offset: number; size: number; node: React.ReactNode; side: React.ReactNode; children?: React.ReactNode; extra?: React.ReactNode }) {
  const cx = width / 2 + offset;
  const right = offset <= 0;
  const labelLeft = right ? cx + size / 2 + 12 : 0;
  const labelWidth = right ? width - labelLeft : cx - size / 2 - 12;
  return (
    <View>
      <View style={{ height: size, width }}>
        <View style={{ position: 'absolute', left: cx - size / 2, top: 0 }}>{node}</View>
        <View style={{ position: 'absolute', left: labelLeft, width: labelWidth, top: 0, bottom: 0, justifyContent: 'center', alignItems: right ? 'flex-start' : 'flex-end', gap: 2 }}>{side}</View>
        {extra}
      </View>
      {children}
    </View>
  );
}

function UpNextCard({ info, cx, onStart, onRestart }: { info: UpNextInfo; cx: number; onStart: (id: string, resume: boolean) => void; onRestart: (id: string) => void }) {
  const t = useT();
  const p = kp();
  const { lesson, place } = info;
  const left = place ? Math.max(1, Math.round(lesson.minutes * (1 - place.block / Math.max(1, lesson.blocks.length)))) : 0;
  const chip = (art: ArtName, text: string, tone: 'plain' | 'gold' | 'mint' = 'plain') => {
    const bg = tone === 'gold' ? p.goldBg : tone === 'mint' ? p.mintBg : p.halo;
    const fg = tone === 'gold' ? p.goldInk : tone === 'mint' ? p.mintInk : p.text;
    return (
      <View key={text} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingLeft: 6, paddingRight: 10, borderRadius: 999, backgroundColor: bg }}>
        <ArtIcon name={art} size={20} />
        <T k="sm" w="800" color={fg}>
          {text}
        </T>
      </View>
    );
  };
  return (
    <View style={{ marginTop: 22 }}>
      <View style={{ position: 'absolute', left: cx - 9, top: -9, width: 18, height: 18, backgroundColor: p.card, borderLeftWidth: 2, borderTopWidth: 2, borderColor: K.blue, transform: [{ rotate: '45deg' }], zIndex: 1 }} />
      <View style={{ gap: 10, padding: 16, borderRadius: 20, borderWidth: 2, borderColor: K.blue, backgroundColor: p.card, boxShadow: `0 5px 0 0 ${K.blueEdge}` }}>
        <T k="tag" color={p.primary}>
          {(place ? t('lp.continueTag', { i: info.numberInUnit, n: info.inUnit }) : t('lp.upNext', { i: info.numberInUnit, n: info.inUnit })).toUpperCase()}
        </T>
        <T k="h2" accessibilityRole="header">
          {lesson.title}
        </T>
        {info.sections.length ? (
          <T k="b" color={p.sub}>
            {info.sections.map((s) => s.title).join(' · ')}
          </T>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {chip('ui-clock', t('ln.read', { min: lesson.minutes }))}
          {lesson.questions.length ? chip('explore-quiz', t('ln.questions', { n: lesson.questions.length })) : null}
          {lesson.xp ? chip('icon-xp', t('lp.xpChip', { n: lesson.xp }), 'gold') : null}
          {info.where === 'online' ? chip('premium-download', t('ln.needsNet'), 'gold') : chip('icon-offline-ready', info.where === 'saved' ? t('ln.saved') : t('ln.inApp'), 'mint')}
        </View>
        {place ? (
          <T k="sm" color={p.sub}>
            {t('lp.stopped', { title: place.title, n: left })}
          </T>
        ) : null}
        <Btn label={place ? t('lp.continueBtn') : t('ln.start')} trailingIcon="arrow_forward" onPress={() => onStart(lesson.id, !!place)} accessibilityLabel={`${place ? t('lp.continueBtn') : t('ln.start')}: ${lesson.title}`} />
        {place ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('lp.restart')} onPress={() => onRestart(lesson.id)} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
            <T k="sm" w="900" color={p.primary}>
              {t('lp.restart')}
            </T>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function LearnPath({ pathKey, steps, width, scores, dueByLesson, freshIds, upNext, boss, bossUnitTitle, nextUnit, onStep, onStart, onRestart, onReview }: LearnPathProps) {
  const t = useT();
  const p = kp();
  // The chest stands for the current lesson's own XP; on this path the card under the lesson says that instead.
  const shown = steps.filter((s) => s.kind !== 'chest' && !(boss && s.kind === 'test'));
  const nowAt = shown.findIndex((s) => s.kind === 'now');
  // The stop that has just unlocked plays its moment (canvas "BoshPlus app animations", board 2).
  const nowStep = nowAt >= 0 ? shown[nowAt] : null;
  const unlock = usePathUnlock(pathKey, nowStep && 'lessonId' in nowStep ? nowStep.lessonId : null, shown.flatMap((s) => (s.kind === 'done' ? [s.lessonId] : [])));
  // The lesson the student is up to always takes the left-of-middle place, so its card's pointer lines up with it.
  const phase = nowAt >= 0 ? (((1 - nowAt) % OFFSETS.length) + OFFSETS.length) % OFFSETS.length : 0;
  const offsetOf = (i: number) => OFFSETS[(phase + i) % OFFSETS.length];
  const fresh = (id: string) => (freshIds.has(id) ? <NewTag label={t('lx.new')} /> : null);

  return (
    <View accessibilityLabel={t('lx.a11yPath')} style={{ width, alignSelf: 'center' }}>
      {shown.map((step, i) => {
        const offset = offsetOf(i);
        const link = i > 0 ? <Link width={width} from={offsetOf(i - 1)} to={offset} /> : null;
        const press = () => onStep(step);
        if (step.kind === 'done') {
          const score = scores[lessonScoreKey(step.lessonId)];
          const stars = score ? starsFor(score) : 1;
          const due = dueByLesson[step.lessonId] ?? 0;
          const tag = stars === 3 ? null : !score ? t('lp.quizStars') : stars === 2 ? t('lp.thirdStar') : t('lp.moreStars');
          const reviewSide = offset <= 0 ? 'left' : 'right';
          return (
            <View key={step.lessonId}>
              {link}
              <Row
                width={width}
                offset={offset}
                size={NODE}
                node={
                  <Node size={NODE} bg={K.mint} lip={K.mintEdge} label={`${t('lx.a11yDone', { n: step.number, title: step.title })} ${t('lp.starsA11y', { n: stars })}`} onPress={press}>
                    <Ms name="check" size={36} color="#052e16" fill />
                  </Node>
                }
                side={
                  <>
                    <T k="lbl" numberOfLines={2}>
                      {step.title}
                    </T>
                    <Stars n={stars} label={t('lp.starsA11y', { n: stars })} />
                    {tag ? (
                      <T k="tag" color={p.primary} style={{ fontSize: 11 }}>
                        {tag.toUpperCase()}
                      </T>
                    ) : null}
                  </>
                }
                extra={
                  due > 0 ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('lp.refreshA11y', { title: step.title, n: due, m: Math.max(1, Math.round(due * 0.5)) })}
                      onPress={onReview}
                      style={{ position: 'absolute', ...(reviewSide === 'left' ? { left: 0 } : { right: 0 }), top: -6, width: 96, alignItems: 'center', gap: 2 }}
                    >
                      <View style={{ width: 52, height: 52, borderRadius: 999, borderWidth: 3, borderColor: K.gold, backgroundColor: p.goldBg, alignItems: 'center', justifyContent: 'center', boxShadow: `0 4px 0 0 ${K.goldEdge}` }}>
                        <ArtIcon name="review-cards" size={32} />
                      </View>
                      <T k="sm" w="900">
                        {t('lp.refresh')}
                      </T>
                      <T k="tag" color={p.goldInk} style={{ fontSize: 10 }}>
                        {t('lp.refreshMeta', { n: due, m: Math.max(1, Math.round(due * 0.5)) })}
                      </T>
                    </Pressable>
                  ) : null
                }
              />
            </View>
          );
        }
        if (step.kind === 'now') {
          const cx = width / 2 + offset;
          return (
            <View key={step.lessonId}>
              {link}
              <Row
                width={width}
                offset={offset}
                size={NOW}
                node={
                  <UnlockBounce play={unlock}>
                    <Node size={NOW} bg={K.blue} lip={K.blueEdge} halo label={t('lx.a11yNow', { n: step.number, title: step.title, min: step.minutes, q: step.questions })} onPress={press}>
                      <UnlockCover play={unlock} size={NOW} />
                      <UnlockPlay play={unlock}>
                        <Ms name="play_arrow" size={44} color="#ffffff" fill />
                      </UnlockPlay>
                    </Node>
                  </UnlockBounce>
                }
                side={
                  unlock !== null ? (
                    <>
                      <UnlockTag play={unlock} />
                      {fresh(step.lessonId)}
                    </>
                  ) : (
                    fresh(step.lessonId)
                  )
                }
              >
                {upNext ? <UpNextCard info={upNext} cx={cx} onStart={onStart} onRestart={onRestart} /> : null}
              </Row>
            </View>
          );
        }
        if (step.kind === 'open') {
          return (
            <View key={step.lessonId}>
              {link}
              <Row
                width={width}
                offset={offset}
                size={NODE}
                node={
                  <Node size={NODE} bg={p.tint} lip={K.blueEdge} label={t('lx.a11yOpen', { n: step.number, title: step.title, min: step.minutes })} onPress={press}>
                    <Ms name="menu_book" size={30} color={p.primary} />
                  </Node>
                }
                side={
                  <>
                    <T k="lbl" numberOfLines={2}>
                      {step.title}
                    </T>
                    <T k="tag" color={p.primary} style={{ fontSize: 11 }}>
                      {t('lx.openNote', { min: step.minutes }).toUpperCase()}
                    </T>
                    {fresh(step.lessonId)}
                  </>
                }
              />
            </View>
          );
        }
        if (step.kind === 'locked') {
          return (
            <View key={step.lessonId}>
              {link}
              <Row
                width={width}
                offset={offset}
                size={NODE}
                node={
                  <Node size={NODE} bg={p.track} lip={p.line} label={`${t('lx.a11yLocked', { title: step.title })} ${t('lx.lockedAfter', { n: step.number - 1 })}`} onPress={press}>
                    <ArtIcon name="ui-lock" size={40} style={{ opacity: 0.8 }} />
                  </Node>
                }
                side={
                  <>
                    <T k="lbl" color={p.mute} numberOfLines={2}>
                      {step.title}
                    </T>
                    <T k="tag" color={p.mute} style={{ fontSize: 11 }}>
                      {(step.number > 1 ? t('lx.lockedAfter', { n: step.number - 1 }) : t('lx.locked')).toUpperCase()}
                    </T>
                    {fresh(step.lessonId)}
                  </>
                }
              />
            </View>
          );
        }
        if (step.kind === 'test') {
          const shut = step.state === 'locked';
          return (
            <View key={`test-${step.unitId}`}>
              {link}
              <Row
                width={width}
                offset={offset}
                size={NODE}
                node={
                  <Node size={NODE} bg={step.state === 'passed' ? K.mint : shut ? p.track : K.blue} lip={step.state === 'passed' ? K.mintEdge : shut ? p.line : K.blueEdge} label={shut ? t('lx.a11yLocked', { title: t('lx.a11yTest', { n: step.questions }) }) : t('lx.a11yTest', { n: step.questions })} onPress={press}>
                    <Ms name="quiz" size={32} color={shut ? p.mute : step.state === 'passed' ? '#052e16' : '#ffffff'} />
                  </Node>
                }
                side={
                  <>
                    <T k="lbl" color={shut ? p.mute : p.text}>
                      {t('lx.unitTest')}
                    </T>
                    <T k="tag" color={shut ? p.mute : step.state === 'passed' ? p.mintInk : p.primary} style={{ fontSize: 11 }}>
                      {(step.state === 'passed' ? t('lx.passed') : t('lx.questions', { n: step.questions })).toUpperCase()}
                    </T>
                  </>
                }
              />
            </View>
          );
        }
        return null;
      })}

      {boss ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('lx.bossTag')}. ${t('ln.testTitle', { unit: bossUnitTitle ?? '' })}. ${t(boss.state === 'locked' ? 'lp.bossLocked' : boss.state === 'open' ? 'lp.bossOpen' : 'lp.bossPassed', { q: boss.questions, n: boss.lessons })}`}
          onPress={() => onStep(boss)}
          style={{ marginTop: 28, flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14, borderRadius: 20, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${p.line}`, borderWidth: boss.state === 'open' ? 2 : 0, borderColor: K.blue }}
        >
          <ArtIcon name="level-boss" size={56} style={boss.state === 'locked' ? { opacity: 0.7 } : undefined} />
          <View style={{ flex: 1, gap: 2 }}>
            <T k="tag" color={boss.state === 'open' ? p.primary : p.mute}>
              {t('lx.bossTag')}
            </T>
            <T k="b" w="900">
              {t('ln.testTitle', { unit: bossUnitTitle ?? '' })}
            </T>
            <T k="sm" color={p.sub}>
              {t(boss.state === 'locked' ? 'lp.bossLocked' : boss.state === 'open' ? 'lp.bossOpen' : 'lp.bossPassed', { q: boss.questions, n: boss.lessons })}
            </T>
          </View>
          {boss.state === 'locked' ? <ArtIcon name="ui-lock" size={28} style={{ opacity: 0.6 }} /> : boss.state === 'open' ? <Ms name="arrow_forward" color={p.primary} /> : <ArtIcon name="ui-done" size={28} />}
        </Pressable>
      ) : null}

      {nextUnit ? (
        <View style={{ marginTop: 16, flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: '#c3c7ff' }}>
          <ArtIcon name="ui-flag" size={30} />
          <T k="sm" color={p.sub} style={{ flex: 1 }}>
            {t('lp.nextUnit', { n: nextUnit.number, title: nextUnit.title, count: nextUnit.lessons })}
          </T>
        </View>
      ) : null}
    </View>
  );
}

/** The stars a finished lesson has earned, and its best quiz in words, for the Stars sheet. */
export function starInfo(score: Score | undefined) {
  return { stars: score ? starsFor(score) : 1, pct: scorePct(score) };
}

