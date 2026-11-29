import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Image } from 'expo-image';
import { images } from '@/assets';
import { Bar, Btn, Col, Hdr, Hero, Ico, IconBtn, K, KCard, KPill, Ms, Pulse, Ring, Rise, Row, Segs, T, kp } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { itemsWithProgress, nextItem, type PlanDay, type PlanItem } from '@/lib/exam-plan';
import { haptic } from '@/lib/haptics';
import { planItemLabel } from '@/lib/plan-labels';
import { planItemHref, useExamPlan } from '@/lib/useExamPlan';
import { useSettingsStore } from '@/store/settings';

const parse = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const STATE_ICON = { done: 'check', missed: 'priority_high', today: 'play_arrow', upcoming: 'radio_button_unchecked', exam: 'flag', before: 'remove' } as const;

/** The exam-countdown plan: today's list with a Start button, then every week to the exam, day by day. */
export default function StudyPlanScreen() {
  const router = useRouter();
  const t = useT();
  const locale = useSettingsStore((s) => (s.language === 'fr' ? 'fr-FR' : 'en-GB'));
  const plan = useExamPlan();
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
  if (!plan) {
    return (
      <Screen tabBar={false} bottomPad={32}>
        <Hdr inset={false} title={t('plan.title')} onBack={back} />
        <View style={{ paddingHorizontal: 16 }}>
          <KCard flat style={{ alignItems: 'center', gap: 10 }}>
            <Ms name="event" size={36} color={p.primary} />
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
  const share = new Map<string, number>();
  for (const w of plan.weeks) for (const d of w.days) if (d.state !== 'done' && d.state !== 'missed' && d.state !== 'before') for (const i of d.items) if (i.subject) share.set(i.subject, (share.get(i.subject) ?? 0) + i.minutes);
  const shareTotal = [...share.values()].reduce((a, b) => a + b, 0);
  const subjects = [...share.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const BAR_TONES = ['rose', 'violet', 'blue', 'mint', 'orange'] as const;
  return (
    <Screen tabBar={false} bottomPad={32}>
      <Hdr inset={false} title={t('plan.title')} onBack={back} right={<IconBtn icon="edit_calendar" label={t('plan.noExamCta')} onPress={() => router.push('/academic-profile')} />} />
      <View style={{ paddingHorizontal: 16, gap: 16 }}>
        <Rise>
          <Hero>
            <Row gap={14}>
              <Ring size="md" value={Math.round(((weekNo - 1) / Math.max(1, total)) * 100)} color={K.gold} track="rgba(255,255,255,0.18)" hole={p.hero}>
                <T k="h2" color="#ffffff">
                  {plan.daysLeft}
                </T>
              </Ring>
              <Col gap={4} f1>
                <T k="tag" color={K.gold}>
                  {t('plan.countdown')}
                </T>
                <T k="h3" color="#ffffff" accessibilityRole="header">
                  {plan.daysLeft === 0 ? t('plan.examToday') : plan.daysLeft === 1 ? t('plan.dayToExam') : t('plan.daysToExam', { n: plan.daysLeft })}
                </T>
                <T k="sm" color={p.heroSub}>
                  {t('plan.week', { n: weekNo, total })} · {phaseText}
                </T>
              </Col>
            </Row>
          </Hero>
        </Rise>

        {today && today.state !== 'exam' && todayItems.length > 0 ? (
          <Rise delay={60}>
            <Col gap={10}>
              <Row between>
                <T k="h3" accessibilityRole="header">
                  {t('plan.quests')}
                </T>
                <KPill tone="gold" label={t('plan.questsDone', { n: doneCount, total: todayItems.length })} />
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
              <T k="sm" center color={next ? p.sub : p.primary}>
                {next ? t('plan.inAll', { n: todayMinutes }) : t('plan.allDone')}
              </T>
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
            <KCard style={{ gap: 12 }}>
              <Row between accessibilityRole="list">
                {shown.days.map((day) => (
                  <DayDot key={day.date} day={day} t={t} short={dayName(day.date, { weekday: 'short' })} full={dayName(day.date, { weekday: 'long', day: 'numeric', month: 'long' })} />
                ))}
              </Row>
              {boss && bossItem ? (
                <>
                  <View style={{ height: 1, backgroundColor: p.line }} />
                  <Row gap={10}>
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
                {subjects.map(([name, mins], i) => {
                  const pct = Math.round((mins / Math.max(1, shareTotal)) * 100);
                  return (
                    <Col key={name} gap={6}>
                      <Row between>
                        <T k="lbl">{name}</T>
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

const DOT = 36;

function DayDot({ day, short, full, t }: { day: PlanDay; short: string; full: string; t: ReturnType<typeof useT> }) {
  const p = kp();
  const isToday = day.state === 'today';
  const fill = day.state === 'done' ? 'mint' : day.state === 'missed' ? 'rose' : day.state === 'exam' ? 'gold' : isToday ? 'blue' : undefined;
  const first = day.items[0];
  const icon = day.state === 'upcoming' ? (first ? KIND_LOOK[first.kind].icon : 'bedtime') : STATE_ICON[day.state];
  const label = day.state === 'before' ? `${full}. ${t('plan.beforeStart')}` : `${full}. ${day.state === 'missed' ? `${t('plan.missed')}. ` : ''}${day.items.length ? day.items.map((i) => planItemLabel(i, t)).join(', ') : t('plan.restDay')}`;
  const dot = <Ico size="sm" round fill={fill} tone={fill ? undefined : 'grey'} icon={icon} iconSize={18} iconFill={day.state !== 'upcoming'} />;
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={label} style={{ alignItems: 'center', gap: 4 }}>
      <View>
        {isToday ? <Pulse size={DOT} spread={6} /> : null}
        {dot}
      </View>
      <T k="tag" color={isToday ? p.primary : p.sub}>
        {short}
      </T>
    </View>
  );
}
