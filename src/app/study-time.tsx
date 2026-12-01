import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { Btn, Col, Field, Grid, Hdr, Hero, IconBtn, K, KCard, KPill, Ms, Note, Ring, Rise, Row, T, kp } from '@/components/kit';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { Screen } from '@/components/layout/Screen';
import { GameIcon } from '@/components/ui/GameIcon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { addDays, dayKey } from '@/lib/progress';
import { GOAL_STEP, formatDuration, goalPercent, heatmap, minutesOf, monthGrid, shiftMonth, studyStreak, totals, weekMinutes, weekStart, type HeatCell } from '@/lib/study-time';
import { hasReport, weeklyReport } from '@/lib/today';
import { useSettingsStore } from '@/store/settings';
import { MAX_DAY_MINUTES, MAX_NOTE, minutesByDay, secOf, useStudyLog } from '@/store/studyLog';
import { useUserStore } from '@/store/user';

const GAP = 2;

const parse = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Study time at a glance: this week against the goal, day by day, the goal, last week, six months of days, a month calendar, and a card for any day to see, add to or write a note on. */
export default function StudyTimeScreen() {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const language = useSettingsStore((s) => s.language);
  const locale = language === 'fr' ? 'fr-FR' : 'en-GB';
  const days = useStudyLog((s) => s.days);
  const weeklyGoal = useStudyLog((s) => s.weeklyGoal);
  const setMinutes = useStudyLog((s) => s.setMinutes);
  const setNote = useStudyLog((s) => s.setNote);
  const setWeeklyGoal = useStudyLog((s) => s.setWeeklyGoal);
  const daily = useUserStore((s) => s.daily);
  const { width } = useWindowDimensions();
  const today = dayKey();
  const [selected, setSelected] = useState(today);
  const [shown, setShown] = useState(() => ({ year: new Date().getFullYear(), month: new Date().getMonth() }));

  const byDay = useMemo(() => minutesByDay(days), [days]);
  const map = useMemo(() => heatmap(today, byDay), [today, byDay]);
  const grid = useMemo(() => monthGrid(shown.year, shown.month), [shown]);
  const sum = useMemo(() => totals(byDay), [byDay]);
  const week = weekMinutes(today, byDay);
  const report = useMemo(() => weeklyReport(today, byDay, weeklyGoal), [today, byDay, weeklyGoal]);
  const streak = studyStreak(today, byDay);
  const met = week >= weeklyGoal;
  const dayName = (key: string, options: Intl.DateTimeFormatOptions) => parse(key).toLocaleDateString(locale, options);
  const monday = weekStart(today);
  const thisWeek = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const high = Math.max(60, ...thisWeek.map((k) => byDay[k] ?? 0));
  const letter = (key: string) => dayName(key, { weekday: 'narrow' });
  // How much a day reaches the goal by Sunday, counting today.
  const daysLeft = 7 - thisWeek.indexOf(today);
  const toGo = Math.max(0, weeklyGoal - week);
  const pace = toGo === 0 ? t('home.week.goalMet') : t(daysLeft <= 1 ? 'hx.week.paceToday' : 'hx.week.pace', { n: Math.ceil(toGo / Math.max(1, daysLeft)) });

  const HEAT: Record<HeatCell['level'], string> = { 0: p.track, 1: '#c9d2ff', 2: '#8a9bff', 3: K.blue, 4: p.hero === '#2f3a85' ? '#1b2163' : K.gold };

  const pick = (key: string) => {
    haptic.select();
    setSelected(key);
    const d = parse(key);
    setShown({ year: d.getFullYear(), month: d.getMonth() });
  };

  // The heat map's cell size comes from the room there is: screen width minus the page and card padding.
  const cell = Math.max(6, Math.floor((width - 32 - 32 - GAP * (map.columns.length - 1)) / map.columns.length));
  const sel = days[selected];
  const selMinutes = minutesOf(secOf(sel));
  const future = selected > today;
  const log = daily[selected];
  const facts = [log?.xp ? t('studytime.xp', { n: log.xp }) : null, log?.questions ? t('studytime.questions', { n: log.questions }) : null, log?.lessons ? t('studytime.lessons', { n: log.lessons }) : null].filter(Boolean) as string[];
  const dayLabel = (key: string, minutes: number) =>
    minutes > 0 ? t('studytime.dayMinutes', { day: dayName(key, { day: 'numeric', month: 'long' }), time: formatDuration(minutes) }) : t('studytime.dayNone', { day: dayName(key, { day: 'numeric', month: 'long' }) });

  return (
    <Screen tabBar={false} bottomPad={32}>
      <Hdr inset={false} title={t('studytime.title')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} right={<IconBtn icon="add" label={t('studytime.addHeader')} onPress={() => pick(today)} />} />
      <View style={{ paddingHorizontal: 16, gap: 16 }}>
        <Rise>
          <Hero style={{ gap: 14 }}>
            <Row gap={14}>
              <Ring size="md" value={goalPercent(week, weeklyGoal)} color={K.gold} track="rgba(255,255,255,0.18)" hole={p.hero}>
                {met ? <Ms name="trophy" fill size={32} color={K.gold} /> : <T k="h3" color="#ffffff">{`${goalPercent(week, weeklyGoal)}%`}</T>}
              </Ring>
              <Col gap={2} f1>
                <T k="tag" color={K.gold}>
                  {met ? t('studytime.goalReachedTag') : t('studytime.thisWeek')}
                </T>
                <T k="big" color="#ffffff" accessibilityRole="header">
                  {formatDuration(week)}
                </T>
                <T k="sm" color={p.heroSub}>
                  {t('studytime.ofGoal', { goal: formatDuration(weeklyGoal) })}
                </T>
              </Col>
            </Row>
            <View accessible accessibilityRole="image" accessibilityLabel={t('studytime.weekChart', { list: thisWeek.map((k) => `${dayName(k, { weekday: 'long' })} ${formatDuration(byDay[k] ?? 0)}`).join(', ') })} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 92 }}>
              {thisWeek.map((k) => {
                const m = byDay[k] ?? 0;
                const isToday = k === today;
                const ahead = k > today;
                return (
                  <View key={k} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4, height: '100%' }}>
                    <View style={{ width: '100%', minHeight: 6, height: `${Math.round((m / high) * 72)}%`, borderRadius: 8, backgroundColor: m > 0 ? K.gold : ahead ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.18)', borderWidth: isToday && m === 0 ? 2 : 0, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.5)' }} />
                    <T k="tag" w={isToday ? '900' : '800'} color={isToday ? '#ffffff' : p.heroSub}>
                      {letter(k)}
                    </T>
                  </View>
                );
              })}
            </View>
            <Row gap={10} style={{ paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.1)' }}>
              <GameIcon name="local_fire_department" size={26} />
              <T k="sm" color="#ffffff" style={{ flex: 1 }}>
                {`${streak === 0 ? t('studytime.noStreak') : streak === 1 ? t('studytime.streakOne') : t('studytime.streakMany', { n: streak })} · ${pace}`}
              </T>
            </Row>
            <Btn tone="gold" icon="timer" label={t('studytime.focus')} onPress={() => router.push({ pathname: '/study-tools/room-live', params: { solo: '1', f: '25', b: '5', r: '1', s: 'general' } })} />
          </Hero>
        </Rise>

        <Rise delay={120}>
          <KCard style={{ gap: 12 }}>
            <Row between>
              <T k="h3" accessibilityRole="header">
                {t('studytime.weeklyGoal')}
              </T>
              {met ? <KPill tone="gold" label={t('studytime.levelUpGoal')} /> : null}
            </Row>
            <Row gap={12}>
              <IconBtn solid icon="remove" label={t('studytime.goalLess')} disabled={weeklyGoal <= GOAL_STEP} onPress={() => setWeeklyGoal(weeklyGoal - GOAL_STEP)} />
              <Col f1 style={{ alignItems: 'center' }}>
                <T k="h1">{formatDuration(weeklyGoal)}</T>
                <T k="sm" color={p.sub}>
                  {t('studytime.eachWeek')}
                </T>
              </Col>
              <IconBtn solid icon="add" label={t('studytime.goalMore')} onPress={() => setWeeklyGoal(weeklyGoal + GOAL_STEP)} />
            </Row>
            <T k="sm" center color={p.sub}>
              {met ? t('studytime.goalPast') : t('studytime.goalLeft', { time: formatDuration(weeklyGoal - week) })}
            </T>
          </KCard>
        </Rise>

        {hasReport(report) ? (
          <Rise delay={180}>
            <KCard style={{ gap: 10 }}>
              <Row between>
                <T k="h3" accessibilityRole="header">
                  {t('studytime.lastWeek')}
                </T>
                <KPill tone={report.goalMet ? 'mint' : 'grey'} icon={report.goalMet ? 'check_circle' : 'flag'} label={report.goalMet ? t('studytime.goalMet') : t('studytime.goalMissed')} />
              </Row>
              <Grid cols={3} gap={8}>
                <StatTile art="ui-clock" value={formatDuration(report.total)} label={t('studytime.studiedTag')} />
                <StatTile art="study-plan" value={String(report.activeDays)} label={t('studytime.daysTag')} />
                <StatTile art="ui-star" value={report.best ? formatDuration(report.best.minutes) : '–'} label={t('studytime.bestDay')} />
              </Grid>
              <T k="sm" color={p.sub}>
                {report.changePercent === null ? t('studytime.noWeekBefore') : report.changePercent === 0 ? t('studytime.sameAsBefore') : t(report.changePercent > 0 ? 'studytime.upBy' : 'studytime.downBy', { n: Math.abs(report.changePercent) })}
                {report.best ? ` · ${t('studytime.bestOn', { day: dayName(report.best.key, { weekday: 'long' }), time: formatDuration(report.best.minutes) })}` : ''}
              </T>
            </KCard>
          </Rise>
        ) : null}

        <Rise delay={240}>
          <KCard style={{ gap: 12 }}>
            <Row between>
              <T k="h3" accessibilityRole="header">
                {t('studytime.heatTitle')}
              </T>
              <Row gap={4} center>
                <T k="tag" color={p.sub}>
                  {t('studytime.less')}
                </T>
                {([0, 1, 2, 3, 4] as const).map((l) => (
                  <View key={l} style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: HEAT[l] }} />
                ))}
                <T k="tag" color={p.sub}>
                  {t('studytime.more')}
                </T>
              </Row>
            </Row>
            <View style={{ flexDirection: 'row', gap: GAP }}>
              {map.columns.map((column, c) => (
                <View key={c} style={{ gap: GAP }}>
                  {column.map((d) => (
                    <Pressable
                      key={d.key}
                      accessibilityRole="button"
                      accessibilityLabel={dayLabel(d.key, d.minutes)}
                      accessibilityState={{ selected: d.key === selected, disabled: d.future }}
                      disabled={d.future}
                      onPress={() => pick(d.key)}
                      style={{ width: cell, height: cell, borderRadius: 3, backgroundColor: HEAT[d.level], opacity: d.future ? 0.35 : 1, borderWidth: d.key === selected ? 2 : 0, borderColor: p.text }}
                    />
                  ))}
                </View>
              ))}
            </View>
            <View style={{ height: 16 }}>
              {/* A month that starts fewer than 3 weeks before the next has no room for its name: it is left out. */}
              {map.months.filter((m, i) => (map.months[i + 1]?.column ?? Infinity) - m.column >= 3).map((m) => (
                <T key={`${m.year}-${m.month}`} k="tag" color={p.sub} maxFontSizeMultiplier={1} style={{ position: 'absolute', left: m.column * (cell + GAP) }}>
                  {new Date(m.year, m.month, 1).toLocaleDateString(locale, { month: 'short' })}
                </T>
              ))}
            </View>
            <View style={{ height: 1.5, backgroundColor: p.line }} />
            <Grid cols={3} gap={8}>
              <Total value={formatDuration(sum.totalMinutes)} label={t('studytime.total')} />
              <Total value={String(sum.activeDays)} label={t('studytime.activeDays')} />
              <Total value={sum.best ? formatDuration(sum.best.minutes) : '–'} label={t('studytime.bestDay')} />
            </Grid>
          </KCard>
        </Rise>

        <Rise delay={300}>
          <KCard style={{ gap: 12 }}>
            <Row between>
              <IconBtn icon="chevron_left" label={t('studytime.prevMonth')} onPress={() => setShown((s) => shiftMonth(s.year, s.month, -1))} />
              <T k="h3" accessibilityRole="header">
                {new Date(shown.year, shown.month, 1).toLocaleDateString(locale, { month: 'long', year: 'numeric' })}
              </T>
              <IconBtn icon="chevron_right" label={t('studytime.nextMonth')} onPress={() => setShown((s) => shiftMonth(s.year, s.month, 1))} />
            </Row>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {grid[0].map((c) => (
                <T key={c.key} k="tag" center color={p.mute} style={{ flex: 1 }}>
                  {letter(c.key)}
                </T>
              ))}
            </View>
            {grid.map((weekRow, r) => (
              <View key={r} style={{ flexDirection: 'row', gap: 4 }}>
                {weekRow.map((c) => {
                  const minutes = byDay[c.key] ?? 0;
                  const isSelected = c.key === selected;
                  const isToday = c.key === today;
                  const bg = isSelected ? K.blue : minutes > 0 ? p.tint : 'transparent';
                  return (
                    <Pressable
                      key={c.key}
                      accessibilityRole="button"
                      accessibilityLabel={dayLabel(c.key, minutes)}
                      accessibilityState={{ selected: isSelected }}
                      onPress={() => pick(c.key)}
                      style={{ flex: 1, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, opacity: c.inMonth ? 1 : 0.35, borderWidth: isToday && !isSelected ? 2 : 0, borderColor: K.blue, boxShadow: isSelected ? '0 3px 0 0 #2741d9' : undefined }}
                    >
                      <T w="800" size={13} color={isSelected ? '#ffffff' : minutes > 0 ? p.primary : p.sub}>
                        {c.day}
                      </T>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </KCard>
        </Rise>

        <Rise delay={360}>
          <KCard tight sel style={{ gap: 10 }}>
            <Row between>
              <T w="800" style={{ flex: 1 }} accessibilityRole="header">
                {dayName(selected, { weekday: 'long', day: 'numeric', month: 'long' })}
              </T>
              {selected === today ? <KPill tone="blue" label={t('studytime.todayPill')} /> : null}
            </Row>
            <Row between>
              <T k="sm" color={p.sub} style={{ flex: 1 }}>
                {future ? t('studytime.future') : selMinutes > 0 ? `${t('studytime.studied')}: ${formatDuration(selMinutes)}` : t('studytime.nothing')}
              </T>
              {selMinutes > 0 ? (
                <Pressable accessibilityRole="button" onPress={() => setMinutes(selected, 0)} hitSlop={8} style={{ minHeight: 36, justifyContent: 'center' }}>
                  <T k="lbl" color={p.sub}>
                    {t('studytime.clearTime')}
                  </T>
                </Pressable>
              ) : null}
            </Row>
            {facts.length > 0 ? (
              <Row gap={6} wrap>
                {facts.map((f) => (
                  <KPill key={f} tone="grey" label={f} />
                ))}
              </Row>
            ) : null}
            {future ? null : (
              <>
                <T k="lbl">{t('studytime.addTime')}</T>
                <Row gap={8}>
                  {[15, 30, 60].map((m) => (
                    <Btn
                      key={m}
                      sm
                      flex
                      tone="soft"
                      icon="add"
                      label={formatDuration(m)}
                      accessibilityLabel={`+${formatDuration(m)}`}
                      disabled={selMinutes >= MAX_DAY_MINUTES}
                      onPress={() => {
                        haptic.tap();
                        setMinutes(selected, selMinutes + m);
                      }}
                    />
                  ))}
                </Row>
                <Field key={selected} defaultValue={sel?.note ?? ''} onEndEditing={(e) => setNote(selected, e.nativeEvent.text)} maxLength={MAX_NOTE} multiline placeholder={t('studytime.notePlaceholder')} style={{ minHeight: 56 }} />
              </>
            )}
          </KCard>
        </Rise>

        <Note icon="info" iconColor={p.primary}>
          {t('studytime.howCounted')}
        </Note>
      </View>
    </Screen>
  );
}

/** A number from last week with its picture, on a plain tile like Profile's (no colour behind the picture). */
function StatTile({ art, value, label }: { art: ArtName; value: string; label: string }) {
  const p = kp();
  return (
    <View accessible accessibilityLabel={`${value} ${label}`} style={{ alignItems: 'center', gap: 2, paddingVertical: 12, paddingHorizontal: 6, borderRadius: 16, backgroundColor: p.card, boxShadow: `0 3px 0 0 ${p.line}`, borderWidth: 1.5, borderColor: p.line }}>
      <ArtIcon name={art} size={30} />
      <T k="num" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {value}
      </T>
      <T k="tag" center color={p.sub}>
        {label}
      </T>
    </View>
  );
}

function Total({ value, label }: { value: string; label: string }) {
  const p = kp();
  return (
    <View style={{ alignItems: 'center' }}>
      <T k="num">{value}</T>
      <T k="tag" color={p.sub}>
        {label}
      </T>
    </View>
  );
}
