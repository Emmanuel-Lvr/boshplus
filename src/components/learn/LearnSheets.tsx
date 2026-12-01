import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';

import { Btn, K, Ms, SheetBody, T, kp } from '@/components/kit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import type { Lesson, Score } from '@/content';
import { WEEKLY_GOALS, type LessonSection } from '@/data/learn';
import { useSheetSound } from '@/hooks/use-sound';
import { useT } from '@/i18n';
import type { Availability } from '@/lessons/downloads';

/* The bottom sheets of the Learn redesign (canvas boards "Lesson preview sheet", "Stars to polish", "Your subjects" and
   "Weekly goal"): each opens over the path and closes by its X, by tapping above it, or with the back gesture. */

function Sheet({ visible, label, onClose, children }: { visible: boolean; label: string; onClose: () => void; children: ReactNode }) {
  useSheetSound(visible);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20,20,43,0.45)' }}>
        <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onClose} style={{ flex: 1 }} />
        <SheetBody style={{ maxHeight: '88%' }}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingTop: 12 }}>
            {children}
          </ScrollView>
        </SheetBody>
      </View>
    </Modal>
  );
}

function Head({ art, tag, title, onClose, tagColor }: { art?: React.ReactNode; tag?: string; title: string; onClose: () => void; tagColor?: string }) {
  const t = useT();
  const p = kp();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      {art}
      <View style={{ flex: 1, gap: 2 }}>
        {tag ? (
          <T k="tag" color={tagColor ?? p.primary}>
            {tag}
          </T>
        ) : null}
        <T k="h2" accessibilityRole="header">
          {title}
        </T>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('lp.close')} onPress={onClose} hitSlop={6} style={{ width: 44, height: 44, borderRadius: 999, backgroundColor: p.halo, alignItems: 'center', justifyContent: 'center' }}>
        <Ms name="close" color={p.text} />
      </Pressable>
    </View>
  );
}

function Fact({ art, value, label, gold }: { art: Parameters<typeof ArtIcon>[0]['name']; value: string; label: string; gold?: boolean }) {
  const p = kp();
  return (
    <View accessible accessibilityLabel={`${value} ${label}`} style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 10, paddingHorizontal: 4, borderRadius: 16, backgroundColor: gold ? p.goldBg : p.card, boxShadow: `0 3px 0 0 ${gold ? '#f1d98a' : p.line}` }}>
      <ArtIcon name={art} size={28} />
      <T k="b" w="900" color={gold ? p.goldInk : p.text}>
        {value}
      </T>
      <T k="tag" color={gold ? p.goldInk : p.sub} style={{ fontSize: 10 }}>
        {label}
      </T>
    </View>
  );
}

/* ------------------------------------------------------------------ lesson preview */

export function LessonPreviewSheet({
  lesson,
  tag,
  sections,
  where,
  done,
  onClose,
  onStart,
  onAsk,
}: {
  lesson: Lesson | null;
  tag: string;
  sections: LessonSection[];
  where: Availability;
  done: boolean;
  onClose: () => void;
  onStart: () => void;
  onAsk: () => void;
}) {
  const t = useT();
  const p = kp();
  return (
    <Sheet visible={lesson !== null} label={t('lp.close')} onClose={onClose}>
      {lesson ? (
        <>
          <Head art={<ArtIcon name="quest-lesson" size={64} />} tag={tag} title={lesson.title} onClose={onClose} />
          {sections.length ? (
            <View style={{ gap: 8, padding: 14, borderRadius: 18, backgroundColor: p.card, boxShadow: `0 3px 0 0 ${p.line}` }}>
              <T k="tag" color={p.sub}>
                {t('lp.learn')}
              </T>
              {sections.map((s) => (
                <View key={s.block} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <ArtIcon name="ui-done" size={22} style={{ opacity: 0.35 }} />
                  <T k="b" w="700" style={{ flex: 1 }}>
                    {s.title}
                  </T>
                </View>
              ))}
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Fact art="ui-clock" value={t('lp.minValue', { n: lesson.minutes })} label={t('lp.reading')} />
            {lesson.questions.length ? <Fact art="explore-quiz" value={String(lesson.questions.length)} label={t('lp.questionsLabel')} /> : null}
            {lesson.xp ? <Fact gold art="icon-xp" value={t('lp.xpChip', { n: lesson.xp })} label={done ? t('lp.xpClaimed') : t('lp.firstTime')} /> : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: where === 'online' ? p.goldBg : p.mintBg }}>
            {where === 'online' ? <ArtIcon name="premium-download" size={26} /> : <ArtIcon name="icon-offline-ready" size={26} />}
            <T k="sm" w="800" color={where === 'online' ? p.goldInk : p.mintInk} style={{ flex: 1 }}>
              {where === 'online' ? t('lp.needsNetLong') : where === 'saved' ? t('lp.savedLong') : t('lp.inAppLong')}
            </T>
          </View>
          <Btn label={done ? t('lp.readAgain') : t('ln.start')} trailingIcon="arrow_forward" onPress={onStart} />
          <Pressable accessibilityRole="button" accessibilityLabel={t('lp.askOllie')} onPress={onAsk} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 52, borderRadius: 16, backgroundColor: p.violetBg, boxShadow: '0 4px 0 0 #d6c8ff' }}>
            <Image source={require('../../../assets/images/mascot/mascot-tutor-avatar.webp')} contentFit="cover" style={{ width: 28, height: 28, borderRadius: 14 }} accessibilityIgnoresInvertColors />
            <T w="900" color={p.violetInk}>
              {t('lp.askOllie')}
            </T>
          </Pressable>
        </>
      ) : null}
    </Sheet>
  );
}

/* ------------------------------------------------------------------ stars */

export function StarsSheet({ lesson, tag, score, onClose, onQuiz, onRead }: { lesson: Lesson | null; tag: string; score: Score | undefined; onClose: () => void; onQuiz: () => void; onRead: () => void }) {
  const t = useT();
  const p = kp();
  const pct = score && score.total ? Math.round((score.correct / score.total) * 100) : null;
  const stars = pct === null ? 1 : pct >= 90 ? 3 : pct >= 60 ? 2 : 1;
  const line = pct === null ? t('lp.noQuizYet') : stars === 3 ? t('lp.bestAll', { c: score!.correct, t: score!.total, pct }) : t('lp.best', { c: score!.correct, t: score!.total, pct, next: stars === 2 ? 90 : 60 });
  const steps = [
    { label: t('lp.oneStar'), note: t('lp.oneStarNote'), got: stars >= 1 },
    { label: t('lp.twoStars'), note: t('lp.twoStarsNote'), got: stars >= 2 },
    { label: t('lp.threeStars'), note: t('lp.threeStarsNote'), got: stars >= 3 },
  ];
  return (
    <Sheet visible={lesson !== null} label={t('lp.close')} onClose={onClose}>
      {lesson ? (
        <>
          <Head art={<ArtIcon name="quest-done" size={64} />} tag={tag} tagColor={p.mintInk} title={lesson.title} onClose={onClose} />
          <View style={{ alignItems: 'center', gap: 8, paddingVertical: 18, paddingHorizontal: 14, borderRadius: 20, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${p.line}` }}>
            <View accessible accessibilityRole="image" accessibilityLabel={t('lp.starsA11y', { n: stars })} style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-end' }}>
              <ArtIcon name="ui-star" size={52} style={stars >= 1 ? undefined : { opacity: 0.22 }} />
              <ArtIcon name="ui-star" size={64} style={stars >= 2 ? undefined : { opacity: 0.22 }} />
              <ArtIcon name="ui-star" size={52} style={stars >= 3 ? undefined : { opacity: 0.22 }} />
            </View>
            <T k="h3">{t('lp.starsA11y', { n: stars })}</T>
            <T k="sm" color={p.sub} center>
              {line}
            </T>
            <View style={{ flexDirection: 'row', gap: 6, alignSelf: 'stretch', marginTop: 4 }}>
              {steps.map((s) => (
                <View key={s.label} style={{ flex: 1, alignItems: 'center', gap: 2, padding: 6, borderRadius: 12, backgroundColor: s.got ? p.goldBg : p.halo }}>
                  <T k="tag" color={s.got ? p.goldInk : p.sub} style={{ fontSize: 11 }}>
                    {s.label}
                  </T>
                  <T k="sm" w="700" color={s.got ? p.goldInk : p.sub} center>
                    {s.note}
                  </T>
                </View>
              ))}
            </View>
          </View>
          <T k="sm" color={p.sub}>
            {t('lp.starsNote')}
          </T>
          <Pressable accessibilityRole="button" accessibilityLabel={stars === 3 ? t('lp.quizAgain') : pct === null ? t('lp.takeQuiz') : t('lp.goStar', { n: stars + 1 })} onPress={onQuiz} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 56, borderRadius: 16, backgroundColor: K.gold, boxShadow: `0 5px 0 0 ${K.goldEdge}` }}>
            <ArtIcon name="ui-star" size={26} />
            <T w="900" color={K.ink}>
              {stars === 3 ? t('lp.quizAgain') : pct === null ? t('lp.takeQuiz') : t('lp.goStar', { n: stars + 1 })}
            </T>
          </Pressable>
          <Btn tone="soft" icon="menu_book" label={t('lp.readAgain')} onPress={onRead} />
        </>
      ) : null}
    </Sheet>
  );
}

/* ------------------------------------------------------------------ your subjects */

export interface SubjectRow {
  key: string;
  name: string;
  picture: ReturnType<typeof require> | null;
  /** The course to switch to, or null for a subject with no lessons yet. */
  courseId: string | null;
  current: boolean;
  done: number;
  total: number;
  /** "Unit 1": where the student is, for the subject being studied. */
  where: string | null;
}

export function SubjectsSheet({ visible, rows, onPick, onChange, onClose }: { visible: boolean; rows: SubjectRow[]; onPick: (row: SubjectRow) => void; onChange: () => void; onClose: () => void }) {
  const t = useT();
  const p = kp();
  return (
    <Sheet visible={visible} label={t('lp.close')} onClose={onClose}>
      <Head title={t('lp.subjectsTitle')} onClose={onClose} />
      <T k="sm" color={p.sub} style={{ marginTop: -8 }}>
        {t('lp.subjectsBody')}
      </T>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('lp.subjectsTitle')} style={{ gap: 10 }}>
        {rows.map((r) => {
          const empty = r.courseId === null;
          const note = empty ? t('lp.noLessonsYet') : r.current ? t('lp.studyingNow', { where: r.where ?? '', done: r.done, total: r.total }) : r.done ? t('lp.someDone', { done: r.done, total: r.total }) : t('lp.notStarted', { total: r.total });
          return (
            <Pressable
              key={r.key}
              accessibilityRole="radio"
              accessibilityState={{ selected: r.current }}
              accessibilityLabel={`${r.name}. ${note}`}
              onPress={() => onPick(r)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 76, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, borderWidth: 2, borderStyle: empty ? 'dashed' : 'solid', borderColor: r.current ? K.blue : empty ? '#c3c7ff' : p.line, backgroundColor: r.current ? p.tint : p.card, boxShadow: empty ? undefined : `0 4px 0 0 ${r.current ? K.blueEdge : p.line}` }}
            >
              {r.picture ? <Image source={r.picture} contentFit="cover" style={{ width: 52, height: 52, borderRadius: 14 }} accessibilityIgnoresInvertColors /> : <View style={{ width: 52, height: 52, borderRadius: 14, backgroundColor: p.halo }} />}
              <View style={{ flex: 1, gap: 4 }}>
                <T k="b" w="900">
                  {r.name}
                </T>
                <T k="sm" w={r.current ? '800' : '400'} color={r.current ? p.primary : p.sub}>
                  {note}
                </T>
                {!empty ? (
                  <View style={{ height: 6, borderRadius: 999, backgroundColor: r.current ? p.card : p.track, overflow: 'hidden' }}>
                    <View style={{ width: `${r.total ? (r.done / r.total) * 100 : 0}%`, height: '100%', backgroundColor: K.blue }} />
                  </View>
                ) : null}
              </View>
              <Ms name={r.current ? 'check_circle' : 'chevron_right'} color={r.current ? p.primary : p.mute} fill={r.current} />
            </Pressable>
          );
        })}
      </View>
      <Btn tone="soft" icon="edit" label={t('lp.changeSubjects')} onPress={onChange} />
      <T k="sm" color={p.sub} center>
        {t('lp.changeSubjectsNote')}
      </T>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ weekly goal */

export function GoalSheet({ visible, goal, byDay, todayIndex, dayLetters, onSave, onReminders, onClose }: { visible: boolean; goal: number; byDay: number[]; todayIndex: number; dayLetters: string[]; onSave: (n: number) => void; onReminders: () => void; onClose: () => void }) {
  const t = useT();
  const p = kp();
  const done = byDay.reduce((a, b) => a + b, 0);
  const levels: Record<number, string> = { 1: t('lp.goalEasy'), 3: t('lp.goalSteady'), 5: t('lp.goalSerious') };
  return (
    <Sheet visible={visible} label={t('lp.close')} onClose={onClose}>
      <Head art={<ArtIcon name="study-plan" size={56} />} title={t('ln.goalTitle')} onClose={onClose} />
      <T k="sm" color={p.sub} style={{ marginTop: -8 }}>
        {goal ? t('lp.goalNow', { done: Math.min(done, goal), goal }) : t('ln.goalPick')}
      </T>
      <View accessible accessibilityRole="image" accessibilityLabel={t('lp.weekA11y', { n: done })} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 12, borderRadius: 18, backgroundColor: p.card, boxShadow: `0 3px 0 0 ${p.line}` }}>
        {byDay.map((n, i) => {
          const today = i === todayIndex;
          return (
            <View key={i} style={{ alignItems: 'center', gap: 4 }}>
              <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: n > 0 ? K.mint : today ? p.card : i < todayIndex ? p.track : p.halo, borderWidth: today && n === 0 ? 2 : 0, borderColor: K.blue }}>
                {n > 0 ? <Ms name="check" size={18} color="#052e16" /> : null}
              </View>
              <T k="tag" color={today ? p.primary : p.sub} style={{ fontSize: 11 }}>
                {dayLetters[i]}
              </T>
            </View>
          );
        })}
      </View>
      <T k="tag" color={p.sub}>
        {t('lp.lessonsAWeek')}
      </T>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('lp.lessonsAWeek')} style={{ flexDirection: 'row', gap: 8 }}>
        {WEEKLY_GOALS.map((n) => {
          const on = n === goal;
          return (
            <Pressable key={n} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={n === 1 ? t('ln.goalOptOne') : t('ln.goalOpt', { n })} onPress={() => onSave(n)} style={{ flex: 1, minHeight: 64, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 2, borderColor: on ? K.blue : p.line, backgroundColor: on ? p.tint : p.card }}>
              <T k="h3" color={on ? p.primary : p.text}>
                {String(n)}
              </T>
              <T k="sm" w="800" color={on ? p.primary : p.sub}>
                {levels[n]}
              </T>
            </Pressable>
          );
        })}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('lp.reminders')} onPress={onReminders} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 16, backgroundColor: p.card, boxShadow: `0 3px 0 0 ${p.line}` }}>
        <ArtIcon name="icon-bell" size={32} />
        <View style={{ flex: 1 }}>
          <T k="b" w="900">
            {t('lp.reminders')}
          </T>
          <T k="sm" color={p.sub}>
            {t('lp.remindersNote')}
          </T>
        </View>
        <Ms name="chevron_right" color={p.mute} />
      </Pressable>
      <T k="sm" color={p.sub}>
        {t('lp.goalKind')}
      </T>
      {goal ? <Btn tone="soft" label={t('lp.noGoal')} onPress={() => onSave(0)} /> : null}
    </Sheet>
  );
}

/* ------------------------------------------------------------------ Short on time? */

export interface QuickOption {
  key: 'lesson' | 'cards' | 'questions';
  art: Parameters<typeof ArtIcon>[0]['name'];
  title: string;
  meta: string;
  /** "7 min", "About 3 min". */
  time: string;
  onPress: () => void;
}

/** Board "Short on time?": a small step that still counts, the next lesson, a few flashcards or a few quick questions. */
export function ShortOnTimeSheet({ visible, options, onClose }: { visible: boolean; options: QuickOption[]; onClose: () => void }) {
  const t = useT();
  const p = kp();
  return (
    <Sheet visible={visible} label={t('lp.close')} onClose={onClose}>
      <Head art={<ArtIcon name="ui-clock" size={56} />} title={t('lp.shortTitle')} onClose={onClose} />
      <T k="b" color={p.sub} style={{ marginTop: -8 }}>
        {t('lp.shortBody')}
      </T>
      {options.map((o) => (
        <Pressable
          key={o.key}
          accessibilityRole="button"
          accessibilityLabel={`${o.title}, ${o.meta}, ${o.time}`}
          onPress={o.onPress}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 14,
            minHeight: 76,
            paddingVertical: 12,
            paddingHorizontal: 14,
            borderRadius: 18,
            backgroundColor: p.card,
            boxShadow: `0 4px 0 0 ${p.line}`,
          }}
        >
          <ArtIcon name={o.art} size={44} />
          <View style={{ flex: 1, gap: 1 }}>
            <T k="b" w="900">
              {o.title}
            </T>
            <T k="sm" color={p.sub} numberOfLines={2}>
              {o.meta}
            </T>
          </View>
          <View style={{ paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: p.halo }}>
            <T k="tag" color={p.primary}>
              {o.time.toUpperCase()}
            </T>
          </View>
        </Pressable>
      ))}
      <T k="sm" center color={p.sub}>
        {t('lp.shortNote')}
      </T>
    </Sheet>
  );
}
