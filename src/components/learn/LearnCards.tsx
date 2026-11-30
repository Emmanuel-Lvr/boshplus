import { Pressable, View } from 'react-native';

import { Bar, Btn, K, KCard, Ms, Rise, T, kp } from '@/components/kit';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import type { Course } from '@/content';
import { WEEKLY_GOALS, type NextStep, type ReviewItem } from '@/data/learn';
import { useT } from '@/i18n';
import type { Availability } from '@/lessons/downloads';

/* The cards at the top of Learn (board "Learn"): one clear next step, honest progress, an optional weekly goal, optional
   review, and what works offline. Each says in words what its colours and pictures show. */

/** Where the next lesson's text is: on the phone (it works offline) or not yet (one connection is needed). */
function Where({ where }: { where: Availability }) {
  const t = useT();
  const p = kp();
  const online = where === 'online';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Ms name={online ? 'cloud_download' : 'offline_pin'} size={16} color={online ? p.goldInk : p.mintInk} />
      <T k="sm" w="800" color={online ? p.goldInk : p.mintInk}>
        {online ? t('ln.needsNet') : where === 'saved' ? t('ln.saved') : t('ln.inApp')}
      </T>
    </View>
  );
}

/**
 * The one thing to do next, and why, with what it takes: the lesson (or the unit test), its unit, time, questions and XP,
 * and whether it opens offline. The button is the screen's main action.
 */
export function UpNextCard({
  step,
  subject,
  name,
  where,
  shownUnit,
  carryOn,
  onStart,
  onTest,
  onShowUnit,
}: {
  step: NextStep;
  subject: string;
  name: string;
  where: Availability | null;
  /** The unit on screen, to offer "Show unit N" when the next step is in another. */
  shownUnit: string;
  /** For a waiting unit test: the lesson the student could carry on with instead. */
  carryOn: { title: string; id: string } | null;
  onStart: (lessonId: string) => void;
  onTest: (unitId: string) => void;
  onShowUnit: (unitId: string) => void;
}) {
  const t = useT();
  const p = kp();

  if (step.kind === 'done') {
    return (
      <Rise>
        <KCard style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }} accessibilityLabel={`${t('ln.doneTitle')}. ${t('ln.doneLine', { subject })}`}>
          <ArtIcon name="quest-done" size={56} />
          <View style={{ flex: 1, gap: 2 }}>
            <T k="h3" accessibilityRole="header">
              {t('ln.doneTitle')}
            </T>
            <T k="sm" color={p.sub}>
              {t('ln.doneLine', { subject })}
            </T>
          </View>
        </KCard>
      </Rise>
    );
  }

  const first = name.trim().split(/\s+/)[0];
  const tag =
    step.kind === 'test'
      ? t('ln.why.test', { n: step.unitNumber })
      : step.kind === 'catchup'
        ? t('ln.why.catchup')
        : step.why === 'welcome-back'
          ? t('ln.why.back')
          : step.why === 'start'
            ? t('ln.why.start')
            : step.why === 'new-unit'
              ? t('ln.why.newUnit', { n: step.unitNumber })
              : t('ln.why.continue', { n: step.unitNumber });
  const line =
    step.kind === 'test'
      ? t('ln.testLine', { unit: step.unit.title, q: step.questions })
      : step.kind === 'catchup'
        ? t('ln.catchupLine', { unit: step.unit.title })
        : step.why === 'welcome-back'
          ? first && first !== 'Student'
            ? t('ln.backLine', { name: first })
            : t('ln.backLineNoName')
          : step.why === 'start'
            ? t('ln.startLine')
            : step.why === 'new-unit'
              ? t('ln.newUnitLine')
              : t('ln.continueLine');
  const unitId = step.unit.id;
  const elsewhere = shownUnit !== 'all' && shownUnit !== unitId;
  const lesson = step.kind === 'test' ? null : step.lesson;
  const title = step.kind === 'test' ? t('ln.testTitle', { unit: step.unit.title }) : lesson!.title;
  const meta = step.kind === 'test' ? t('ln.testMeta', { q: step.questions }) : t('ln.meta', { i: step.numberInUnit, n: step.unit.lessons.length, unit: step.unit.title });
  const facts = lesson ? [t('ln.read', { min: lesson.minutes }), lesson.questions.length ? t('ln.questions', { n: lesson.questions.length }) : null, lesson.xp ? t('ln.xp', { n: lesson.xp }) : null].filter(Boolean).join(' · ') : null;

  return (
    <Rise>
      <KCard style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <ArtIcon name={step.kind === 'test' ? 'plan-exam' : step.kind === 'catchup' ? 'plan-catchup' : 'quest-lesson'} size={52} />
          <View style={{ flex: 1, gap: 2 }}>
            <T k="tag" color={p.primary}>
              {tag.toUpperCase()}
            </T>
            <T k="h3" accessibilityRole="header" numberOfLines={3}>
              {title}
            </T>
            <T k="sm" color={p.sub} numberOfLines={2}>
              {meta}
            </T>
          </View>
        </View>
        <T k="b" color={p.text}>
          {line}
        </T>
        {facts ? (
          <T k="sm" w="800" color={p.sub}>
            {facts}
          </T>
        ) : null}
        {lesson && where ? <Where where={where} /> : null}
        <Btn
          label={step.kind === 'test' ? t('ln.takeTest') : t('ln.start')}
          trailingIcon="arrow_forward"
          onPress={() => (step.kind === 'test' ? onTest(unitId) : onStart(lesson!.id))}
          accessibilityLabel={`${step.kind === 'test' ? t('ln.takeTest') : t('ln.start')}: ${title}`}
        />
        {step.kind === 'test' && carryOn ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('ln.orContinue', { title: carryOn.title })} onPress={() => onStart(carryOn.id)} style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center' }}>
            <T k="sm" w="800" color={p.primary} center>
              {t('ln.orContinue', { title: carryOn.title })}
            </T>
          </Pressable>
        ) : null}
        {elsewhere ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('ln.showUnit', { n: step.unitNumber })} onPress={() => onShowUnit(unitId)} style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center' }}>
            <T k="sm" w="800" color={p.primary} center>
              {t('ln.showUnit', { n: step.unitNumber })}
            </T>
          </Pressable>
        ) : null}
      </KCard>
    </Rise>
  );
}

/** Two honest bars: the unit on screen (or the whole course when every unit is shown) and the whole course. */
export function LearnProgress({ course, unit, doneIds, testLine }: { course: Course; unit: string; doneIds: readonly string[]; testLine: string | null }) {
  const t = useT();
  const p = kp();
  const all = course.units.flatMap((u) => u.lessons);
  const courseDone = all.filter((l) => doneIds.includes(l.id)).length;
  const u = course.units.find((x) => x.id === unit);
  const unitDone = u ? u.lessons.filter((l) => doneIds.includes(l.id)).length : courseDone;
  const unitTotal = u ? u.lessons.length : all.length;
  const rows = u
    ? [
        { label: t('ln.thisUnit'), done: unitDone, total: unitTotal, thick: true },
        { label: t('ln.course'), done: courseDone, total: all.length, thick: false },
      ]
    : [{ label: t('ln.course'), done: courseDone, total: all.length, thick: true }];
  return (
    <KCard style={{ gap: 12 }}>
      {rows.map((r) => (
        <View key={r.label} style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <T k={r.thick ? 'b' : 'sm'} w="800">
              {r.label}
            </T>
            <T k="sm" w="800" color={p.sub}>
              {t('ln.ofLessons', { done: r.done, total: r.total })}
            </T>
          </View>
          <Bar thick={r.thick} thin={!r.thick} value={r.total ? (r.done / r.total) * 100 : 0} accessibilityLabel={`${r.label}: ${t('ln.ofLessons', { done: r.done, total: r.total })}`} />
        </View>
      ))}
      {testLine ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ms name="quiz" size={16} color={p.sub} />
          <T k="sm" color={p.sub} style={{ flex: 1 }}>
            {testLine}
          </T>
        </View>
      ) : null}
    </KCard>
  );
}

/**
 * An optional weekly lesson goal. Unset: three small choices. Set: this week's count in words and dots. A week that went
 * badly is not mentioned: each Monday starts fresh, and meeting the goal says anything more is a bonus.
 */
export function WeeklyGoalCard({ goal, done, onPick, onReminders }: { goal: number; done: number; onPick: (n: number) => void; onReminders: () => void }) {
  const t = useT();
  const p = kp();
  if (!goal) {
    return (
      <KCard flat style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <ArtIcon name="study-plan" size={36} />
          <View style={{ flex: 1 }}>
            <T k="b" w="800">
              {t('ln.goalTitle')}
            </T>
            <T k="sm" color={p.sub}>
              {t('ln.goalPick')}
            </T>
          </View>
        </View>
        <View accessibilityRole="radiogroup" accessibilityLabel={t('ln.goalTitle')} style={{ flexDirection: 'row', gap: 8 }}>
          {WEEKLY_GOALS.map((n) => (
            <Pressable key={n} accessibilityRole="radio" accessibilityState={{ selected: false }} accessibilityLabel={n === 1 ? t('ln.goalOptOne') : t('ln.goalOpt', { n })} onPress={() => onPick(n)} style={{ flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: p.card, borderWidth: 2, borderColor: p.line }}>
              <T k="sm" w="900" color={p.primary}>
                {n === 1 ? t('ln.goalOptOne') : t('ln.goalOpt', { n })}
              </T>
            </Pressable>
          ))}
        </View>
      </KCard>
    );
  }
  const met = done >= goal;
  const line = met ? t('ln.goalMet') : done === 0 ? t('ln.goalFresh') : t('ln.goalKeep', { n: goal - done });
  return (
    <KCard flat style={{ gap: 8 }} accessibilityLabel={`${t('ln.goalTitle')}: ${t('ln.goalProgress', { done: Math.min(done, goal), goal })}. ${line}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <ArtIcon name={met ? 'quest-done' : 'study-plan'} size={36} />
        <View style={{ flex: 1 }}>
          <T k="b" w="800">
            {t('ln.goalProgress', { done: Math.min(done, goal), goal })}
          </T>
          <T k="sm" color={p.sub}>
            {line}
          </T>
        </View>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {Array.from({ length: goal }, (_, i) => (
            <View key={i} style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: i < done ? K.mint : p.track, borderWidth: i < done ? 0 : 1.5, borderColor: p.line }} />
          ))}
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 16 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('ln.goalChange')} onPress={() => onPick(0)} style={{ minHeight: 44, justifyContent: 'center' }}>
          <T k="sm" w="800" color={p.primary}>
            {t('ln.goalChange')}
          </T>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('ln.goalReminders')} onPress={onReminders} style={{ minHeight: 44, justifyContent: 'center' }}>
          <T k="sm" w="800" color={p.primary}>
            {t('ln.goalReminders')}
          </T>
        </Pressable>
      </View>
    </KCard>
  );
}

/** Optional review, clearly apart from the course: flashcards due, questions to fix, a lesson quiz worth another go. */
export function ReviewCard({ items, onOpen }: { items: ReviewItem[]; onOpen: (item: ReviewItem) => void }) {
  const t = useT();
  const p = kp();
  if (!items.length) return null;
  const look: Record<ReviewItem['kind'], ArtName> = { cards: 'review-cards', mistakes: 'ui-wrong', retry: 'plan-catchup' };
  const text = (it: ReviewItem) => (it.kind === 'cards' ? t('ln.reviewCards', { n: it.count }) : it.kind === 'mistakes' ? t('ln.reviewMistakes', { n: it.count }) : t('ln.reviewRetry', { title: it.title, c: it.correct, t: it.total }));
  return (
    <View style={{ gap: 8 }}>
      <View>
        <T k="h3" accessibilityRole="header">
          {t('ln.reviewTitle')}
        </T>
        <T k="sm" color={p.sub}>
          {t('ln.reviewBody')}
        </T>
      </View>
      <KCard p0 style={{ overflow: 'hidden' }}>
        {items.map((it, i) => (
          <Pressable
            key={it.kind}
            accessibilityRole="button"
            accessibilityLabel={text(it)}
            onPress={() => onOpen(it)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderColor: p.line }}
          >
            <ArtIcon name={look[it.kind]} size={32} />
            <T k="b" w="700" style={{ flex: 1 }} numberOfLines={2}>
              {text(it)}
            </T>
            <Ms name="chevron_right" color={p.mute} />
          </Pressable>
        ))}
      </KCard>
    </View>
  );
}

/** Offline, or the check for new lessons failed: what still works, and what needs a connection. */
export function LessonsStatus({ online, lastError, needNet, onRetry }: { online: boolean; lastError: 'offline' | 'server' | null; needNet: number; onRetry: () => void }) {
  const t = useT();
  const p = kp();
  if (online && !lastError) return null;
  const offline = !online;
  return (
    <View accessibilityLiveRegion="polite">
    <KCard flat style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
      <Ms name={offline ? 'cloud_off' : 'sync_problem'} color={p.sub} />
      <View style={{ flex: 1, gap: 2 }}>
        <T k="b" w="800">
          {offline ? t('ln.offlineTitle') : t('ln.checkFailedTitle')}
        </T>
        <T k="sm" color={p.sub}>
          {offline ? (needNet ? t('ln.offlineSome', { n: needNet }) : t('ln.offlineAll')) : t('ln.checkFailed')}
        </T>
      </View>
      {offline ? null : (
        <Pressable accessibilityRole="button" accessibilityLabel={t('ln.tryAgain')} onPress={onRetry} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 }}>
          <T k="sm" w="900" color={p.primary}>
            {t('ln.tryAgain')}
          </T>
        </Pressable>
      )}
    </KCard>
    </View>
  );
}

/** The student's courses when they have more than one: tap to switch. The chosen one is marked in words too. */
export function CourseChips({ courses, active, onPick }: { courses: Course[]; active: string; onPick: (id: string) => void }) {
  const t = useT();
  const p = kp();
  if (courses.length < 2) return null;
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('ln.courses')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {courses.map((c) => {
        const on = c.id === active;
        return (
          <Pressable
            key={c.id}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={c.subject}
            onPress={() => onPick(c.id)}
            style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', borderWidth: 2, borderColor: on ? K.blue : p.line, backgroundColor: on ? p.tint : p.card }}
          >
            <T k="sm" w="900" color={on ? p.primary : p.text}>
              {c.subject}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}
