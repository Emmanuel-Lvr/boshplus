import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Image } from 'expo-image';
import { images } from '@/assets';
import { PlanTicketMoment } from '@/components/moments/PracticeMoments';
import { Bar, Btn, Col, Hdr, Hero, Ico, IconBtn, K, KCard, KPill, Ms, Rise, Row, Segs, T, kp } from '@/components/kit';
import { pathInfo } from '@/academic';
import { subjectArt } from '@/academic/subject-art';
import { useAcademicStore } from '@/store/academic';
import { Screen } from '@/components/layout/Screen';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { itemsWithProgress, nextItem, type PlanDay, type PlanItem } from '@/lib/exam-plan';
import { haptic } from '@/lib/haptics';
import { planItemLabel } from '@/lib/plan-labels';
import { useOnceMoment } from '@/store/appMoments';
import { planItemHref, useExamPlan } from '@/lib/useExamPlan';
import { useSettingsStore } from '@/store/settings';

const parse = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};


/** The exam-countdown plan: today's list with a Start button, then every week to the exam, day by day. */
export default function StudyPlanScreen() {
  const router = useRouter();
  const t = useT();
  const locale = useSettingsStore((s) => (s.language === 'fr' ? 'fr-FR' : 'en-GB'));
  const plan = useExamPlan();
  const profilePath = useAcademicStore((s) => s.profile?.path ?? 'GCE_OL');
  const p = kp();
  const [week, setWeek] = useState(0);

  const open = (item: Parameters<typeof planItemHref>[0]) => {
    const href = planItemHref(item);
    if (href) {
      haptic.tap();
      router.push(href as never);
    }
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  // Today's plan done: the ticket punch (canvas "BoshPlus more app moments", board 5) plays the first time this screen is
  // opened after it, once a day.
  const todayDone = !!plan?.today && plan.today.state !== 'exam' && plan.today.items.length > 0 && nextItem(plan.today) === null;
  const [punch, donePunch] = useOnceMoment(todayDone && plan?.today ? `plan:${plan.today.date}` : null);
  if (!plan) {
    return (
      <Screen tabBar={false} bottomPad={32}>
        <Hdr inset={false} title={t('plan.title')} onBack={back} />
        <View style={{ paddingHorizontal: 16 }}>
          <KCard flat style={{ alignItems: 'center', gap: 10 }}>
            <ArtIcon name="exam-countdown" size={56} />
            <T k="h3" center>
              {t('plan.noExamTitle')}
            </T>
            <T k="sm" center color={p.sub}>
              {t('plan.noExamBody')}
            </T>
            <View style={{ alignSelf: 'stretch', marginTop: 4 }}>
              <Btn label={t('plan.noExamCta')} onPress={() => router.push('/academic-profile')} />
            </View>
          </KCard>
        </View>
      </Screen>
    );
  }

  const shown = plan.weeks[Math.min(week, plan.weeks.length - 1)];
  const today = plan.today;
  const next = nextItem(today);
  const phaseText = plan.phase === 'foundation' ? t('plan.phaseFoundation') : plan.phase === 'revision' ? t('plan.phaseRevision') : t('plan.phaseSprint');
  const dayName = (key: string, options: Intl.DateTimeFormatOptions) => parse(key).toLocaleDateString(locale, options);
  const todayItems = today && today.state !== 'exam' ? itemsWithProgress(today) : [];
  const total = plan.weeks.length;
  const weekNo = Math.min(week, total - 1) + 1;

  const doneCount = todayItems.filter((i) => i.done).length;
  const todayMinutes = todayItems.reduce((n, i) => n + i.minutes, 0);
  const boss = shown.days.find((d) => d.items.some((i) => i.kind === 'paper'));
  const bossItem = boss?.items.find((i) => i.kind === 'paper');
  // Where the time goes: the minutes each subject gets over the rest of the plan.
  const share = new Map<string, { name: string; id: string | null; mins: number }>();
  for (const w of plan.weeks)
    for (const d of w.days)
      if (d.state !== 'done' && d.state !== 'missed' && d.state !== 'before')
        for (const i of d.items)
          if (i.subject) {
            const had = share.get(i.subject);
            share.set(i.subject, { name: i.subject, id: i.subjectId, mins: (had?.mins ?? 0) + i.minutes });
          }
  const shareTotal = [...share.values()].reduce((a, b) => a + b.mins, 0);
  const subjects = [...share.values()].sort((a, b) => b.mins - a.mins).slice(0, 5);
  const phaseName = { foundation: t('plan.phaseNameFoundation'), revision: t('plan.phaseNameRevision'), sprint: t('plan.phaseNameSprint') } as const;
  const phases = [
    { id: 'foundation' as const, days: Math.max(0, plan.daysLeft - 180) },
    { id: 'revision' as const, days: Math.min(120, Math.max(0, plan.daysLeft - 60)) },
    { id: 'sprint' as const, days: Math.min(60, plan.daysLeft) },
  ].filter((ph) => ph.days > 0);
  const BAR_TONES = ['rose', 'violet', 'blue', 'mint', 'orange'] as const;
  // What the ticket moment shows: this week's days, today's step, the two days before it and the next day with a plan.
  const planWeek = plan.weeks.find((w) => w.days.some((d) => d.date === today?.date));
  const ticket = (() => {
    if (!punch || !today || !planWeek) return null;
    const label = (key: string) => dayName(key, { weekday: 'short' }).replace('.', '');
    const what = (d: { items: Parameters<typeof planItemLabel>[0][] }) => d.items.map((i) => planItemLabel(i, t)).join(' + ');
    const counted = planWeek.days.filter((d) => d.target > 0 && d.state !== 'before');
    const doneDays = counted.filter((d) => d.state === 'done' || d.date === today.date).length;
    const idx = planWeek.days.findIndex((d) => d.date === today.date);
    const past = planWeek.days.slice(0, idx).filter((d) => d.state === 'done' && d.items.length > 0);
    const after = planWeek.days.slice(idx + 1).find((d) => d.items.length > 0);
    return {
      week: planWeek.days.map((d) => ({ label: label(d.date).toUpperCase().slice(0, 3), state: d.date === today.date ? ('today' as const) : d.state === 'done' ? ('done' as const) : ('todo' as const) })),
      before: Math.max(0, doneDays - 1),
      after: doneDays,
      total: counted.length,
      past: past.map((d) => ({ day: dayName(d.date, { weekday: 'long' }), what: what(d) })),
      today: { day: dayName(today.date, { weekday: 'long' }), short: label(today.date), what: what(today), minutes: t('plan.minutes', { n: today.items.reduce((n, i) => n + i.minutes, 0) }) },
      next: after ? { day: dayName(after.date, { weekday: 'long' }), what: what(after) } : null,
    };
  })();

  return (
    <>
    <Screen tabBar={false} bottomPad={32}>
      <Hdr inset={false} title={t('plan.title')} onBack={back} right={<IconBtn icon="edit_calendar" label={t('plan.noExamCta')} onPress={() => router.push('/academic-profile')} />} />
      <View style={{ paddingHorizontal: 16, gap: 16 }}>
        <Rise>
          <Hero style={{ gap: 14 }}>
            <Row gap={14}>
              <View style={{ width: 84, height: 84, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' }}>
                <T k="h1" color="#ffffff">
                  {plan.daysLeft}
                </T>
                <T k="tag" color={p.heroSub} style={{ fontSize: 10 }}>
                  {t('plan.daysLeftShort')}
                </T>
              </View>
              <Col gap={4} f1>
                <T k="tag" color={K.gold}>
                  {`${pathInfo(profilePath).short} · ${dayName(plan.examDate, { day: 'numeric', month: 'short', year: 'numeric' })}`.toUpperCase()}
                </T>
                <T k="h3" color="#ffffff" accessibilityRole="header">
                  {plan.daysLeft === 0 ? t('plan.examToday') : plan.daysLeft === 1 ? t('plan.dayToExam') : t('plan.daysToExam', { n: plan.daysLeft })}
                </T>
                <T k="sm" color={p.heroSub}>
                  {phaseText}
                </T>
              </Col>
            </Row>
            {/* The phases from today to the exam, sized by the days in each; the student is always at the start of the first. */}
            <View accessible accessibilityLabel={t('plan.phasesA11y', { phase: phaseName[plan.phase] })} style={{ gap: 6 }}>
              <Row gap={4}>
                {phases.map((ph, i) => (
                  <View key={ph.id} style={{ flex: Math.max(1, ph.days), height: 10, borderRadius: 999, backgroundColor: i === 0 ? K.gold : 'rgba(255,255,255,0.22)' }} />
                ))}
              </Row>
              <Row gap={4}>
                {phases.map((ph) => (
                  <T key={ph.id} k="tag" color={p.heroSub} numberOfLines={1} style={{ flex: Math.max(1, ph.days), fontSize: 10 }}>
                    {phaseName[ph.id]}
                  </T>
                ))}
              </Row>
            </View>
          </Hero>
        </Rise>

        {today && today.state !== 'exam' && todayItems.length > 0 ? (
          <Rise delay={60}>
            <Col gap={10}>
              <Row between>
                <T k="h3" accessibilityRole="header">
                  {`${t('plan.today')} · ${dayName(today.date, { weekday: 'long' })}`}
                </T>
                <KPill tone="gold" label={`${t('plan.questsDone', { n: doneCount, total: todayItems.length })} · ${t('plan.minShort', { n: todayMinutes })}`} />
              </Row>
              <Segs items={todayItems.map((item) => (item.done ? 'ok' : next === item ? 'now' : 'off'))} />
              {todayItems.map((item, i) => {
                const current = !item.done && next === item;
                const look = KIND_LOOK[item.kind];
                return (
                  <KCard key={i} tight sel={current} onPress={item.done ? undefined : () => open(item)} accessibilityLabel={planItemLabel(item, t)} accessibilityState={{ checked: item.done }}>
                    <Row gap={12}>
                      {!item.done && look.art ? (
                        <ArtIcon name={look.art} size={44} />
                      ) : (
                        <Ico fill={item.done ? 'mint' : current ? 'blue' : undefined} tone={item.done || current ? undefined : look.tone} icon={item.done ? 'check' : look.icon} iconFill={item.done} />
                      )}
                      <Col f1>
                        <T w="800" color={item.done ? p.sub : p.text}>
                          {planItemLabel(item, t)}
                        </T>
                        <T k="sm" color={p.sub}>
                          {t('plan.minutes', { n: item.minutes })}
                          {item.done ? ` · ${t('plan.doneShort')}` : ''}
                        </T>
                      </Col>
                      {item.done ? <Ms name="check_circle" fill color={K.mint} /> : <Btn sm tone={current ? 'primary' : 'soft'} label={t('plan.start')} onPress={() => open(item)} />}
                    </Row>
                  </KCard>
                );
              })}
              {next ? null : (
                <T k="sm" center color={p.primary}>
                  {t('plan.allDone')}
                </T>
              )}
            </Col>
          </Rise>
        ) : null}

        <Rise delay={120}>
          <Col gap={10}>
            <Row between>
              <T k="h3" accessibilityRole="header">
                {t('plan.weekMap')}
              </T>
              <Row gap={4} center>
                <IconBtn icon="chevron_left" label={t('plan.prevWeek')} disabled={week <= 0} onPress={() => setWeek(week - 1)} />
                <T k="tag" color={p.sub}>
                  {t('plan.week', { n: weekNo, total })}
                </T>
                <IconBtn icon="chevron_right" label={t('plan.nextWeek')} disabled={week >= total - 1} onPress={() => setWeek(week + 1)} />
              </Row>
            </Row>
            <KCard p0 style={{ gap: 0 }}>
              <View accessibilityRole="list">
                {shown.days.map((day, i) => (
                  <DayRow key={day.date} day={day} t={t} last={i === shown.days.length - 1} short={dayName(day.date, { weekday: 'short' })} full={dayName(day.date, { weekday: 'long', day: 'numeric', month: 'long' })} />
                ))}
              </View>
              {boss && bossItem ? (
                <>
                  <View style={{ height: 1, backgroundColor: p.line }} />
                  <Row gap={10} style={{ padding: 12 }}>
                    <Ms name="flag" fill color={K.gold} />
                    <T k="sm" style={{ flex: 1 }}>
                      <T k="sm" w="800">
                        {t('plan.bossStage', { day: dayName(boss.date, { weekday: 'long' }) })}
                      </T>{' '}
                      {planItemLabel(bossItem, t)} · {t('plan.minutes', { n: bossItem.minutes })}
                    </T>
                  </Row>
                </>
              ) : null}
            </KCard>
          </Col>
        </Rise>

        {subjects.length > 0 ? (
          <Rise delay={180}>
            <Col gap={10}>
              <T k="h3" accessibilityRole="header">
                {t('plan.timeGoes')}
              </T>
              <KCard style={{ gap: 12 }}>
                {subjects.map(({ name, id, mins }, i) => {
                  const pct = Math.round((mins / Math.max(1, shareTotal)) * 100);
                  const art = id ? subjectArt(id) : undefined;
                  return (
                    <Col key={name} gap={6}>
                      <Row between gap={10}>
                        {art ? <Image source={art} contentFit="contain" style={{ width: 32, height: 32 }} accessibilityIgnoresInvertColors /> : null}
                        <T k="lbl" style={{ flex: 1 }} numberOfLines={1}>
                          {name}
                        </T>
                        <T k="tag" color={i === 0 ? K.rose : p.sub}>
                          {i === 0 ? `${t('plan.mostTime')} · ${pct}%` : `${t('plan.steady')} · ${pct}%`}
                        </T>
                      </Row>
                      <Bar value={pct} tone={BAR_TONES[i]} accessibilityLabel={`${name}, ${pct}%`} />
                    </Col>
                  );
                })}
              </KCard>
            </Col>
          </Rise>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: p.halo }}>
          <Image source={images.mascotAvatar} contentFit="contain" style={{ width: 32, height: 32 }} accessibilityIgnoresInvertColors />
          <T k="sm" color={p.sub} style={{ flex: 1 }}>
            {t('plan.adapts')}
          </T>
        </View>
      </View>
    </Screen>
    {ticket ? <PlanTicketMoment {...ticket} onDone={donePunch} /> : null}
    </>
  );
}

const KIND_LOOK: Record<PlanItem['kind'], { icon: string; tone: 'blue' | 'violet' | 'orange' | 'gold' | 'mint' | 'rose' | 'cyan'; art?: ArtName }> = {
  lesson: { icon: 'menu_book', tone: 'blue', art: 'plan-lesson' },
  practice: { icon: 'quiz', tone: 'violet', art: 'drill' },
  catchup: { icon: 'history', tone: 'orange', art: 'plan-catchup' },
  review: { icon: 'style', tone: 'mint', art: 'review-cards' },
  mistakes: { icon: 'build', tone: 'rose', art: 'mistakes' },
  paper: { icon: 'description', tone: 'gold', art: 'plan-paper' },
  exam: { icon: 'flag', tone: 'gold', art: 'plan-exam' },
};

/** One day of the week map: the day, its picture, what is planned and how it went, and its minutes. */
function DayRow({ day, short, full, last, t }: { day: PlanDay; short: string; full: string; last: boolean; t: ReturnType<typeof useT> }) {
  const p = kp();
  const isToday = day.state === 'today';
  const first = day.items[0];
  const art: ArtName =
    day.state === 'before'
      ? 'ui-blank'
      : day.state === 'done'
        ? 'ui-done'
        : day.state === 'missed'
          ? 'plan-catchup'
          : isToday
            ? 'ui-play'
            : day.state === 'exam'
              ? 'plan-exam'
              : first
                ? (KIND_LOOK[first.kind].art ?? 'plan-lesson')
                : 'ui-blank';
  const what = day.state === 'before' ? t('plan.beforeStart') : day.items.length ? day.items.map((i) => planItemLabel(i, t)).join(' + ') : t('plan.restDay');
  const note = day.state === 'before' ? t('plan.notCounted') : day.state === 'done' ? t('plan.doneStudied', { n: day.studied }) : day.state === 'missed' ? t('plan.missedMadeUp') : isToday ? t('plan.today') : '';
  const minutes = day.state === 'before' || day.state === 'exam' ? '' : t('plan.minShort', { n: day.target });
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${full}. ${what}${note ? `. ${note}` : ''}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingVertical: 6, paddingHorizontal: 14, borderBottomWidth: last ? 0 : 1, borderColor: p.line, backgroundColor: isToday ? p.tint : 'transparent', opacity: day.state === 'before' ? 0.7 : 1 }}
    >
      <T k="tag" w="900" color={isToday ? p.primary : p.mute} style={{ width: 36 }}>
        {short.replace('.', '')}
      </T>
      <ArtIcon name={art} size={34} />
      <Col f1>
        <T k="b" w="800" size={14} lh={18} numberOfLines={1}>
          {what}
        </T>
        {note ? (
          <T k="sm" color={day.state === 'missed' ? p.roseInk : p.sub} numberOfLines={1}>
            {note}
          </T>
        ) : null}
      </Col>
      <T k="sm" w="800" color={p.sub}>
        {minutes}
      </T>
    </View>
  );
}
