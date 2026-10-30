import { useMemo, useState } from 'react';
import { Pressable, TextInput, useWindowDimensions, View } from 'react-native';

import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Reveal } from '@/components/ui/motion';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Surface } from '@/components/ui/Surface';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import {
  GOAL_STEP,
  formatDuration,
  goalPercent,
  heatmap,
  minutesOf,
  monthGrid,
  shiftMonth,
  studyStreak,
  totals,
  weekMinutes,
  type HeatCell,
} from '@/lib/study-time';
import { hasReport, weeklyReport } from '@/lib/today';
import { useSettingsStore } from '@/store/settings';
import { MAX_DAY_MINUTES, MAX_NOTE, minutesByDay, secOf, useStudyLog } from '@/store/studyLog';
import { useUserStore } from '@/store/user';
import { colors, FONT_SCALE_CAP } from '@/theme';

const INPUT_FONT = { fontFamily: 'NunitoSans_500Medium', fontSize: 15, lineHeight: 21 } as const;
const GAP = 3;

/** How the heat levels look: faint for no study, then the brand colour getting stronger. */
const HEAT: Record<HeatCell['level'], string> = {
  0: colors['surface-container-high'],
  1: `${colors.primary}40`,
  2: `${colors.primary}80`,
  3: `${colors.primary}BF`,
  4: colors.primary,
};

const parse = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Study time at a glance: a six-month heat map, a month calendar, a weekly goal, and a card for any day to see, add to or write a note on. */
export default function StudyTimeScreen() {
  const t = useT();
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

  const dayName = (key: string, options: Intl.DateTimeFormatOptions) => parse(key).toLocaleDateString(locale, options);
  const weekdays = useMemo(() => Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale, { weekday: 'short' })), [locale]);

  const pick = (key: string) => {
    haptic.select();
    setSelected(key);
    const d = parse(key);
    setShown({ year: d.getFullYear(), month: d.getMonth() });
  };

  // The heat map's cell size comes from the room there is: screen width minus the page and card padding.
  const cell = Math.max(8, Math.floor((width - 32 - 32 - GAP * (map.columns.length - 1)) / map.columns.length));

  const sel = days[selected];
  const selMinutes = minutesOf(secOf(sel));
  const future = selected > today;
  const log = daily[selected];
  const facts = [log?.xp ? t('studytime.xp', { n: log.xp }) : null, log?.questions ? t('studytime.questions', { n: log.questions }) : null, log?.lessons ? t('studytime.lessons', { n: log.lessons }) : null].filter(Boolean);

  return (
    <Screen header={<FlowHeader title={t('studytime.title')} />} headerPadding={8} tabBar={false} bottomPad={32}>
      <View className="gap-space-md px-gutter pb-space-xl pt-space-sm">
        {/* This week against the goal, and the streak */}
        <Reveal index={0}>
          <Surface className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
            <View className="flex-row items-end justify-between">
              <View>
                <Text variant="label-sm" className="uppercase tracking-wider text-on-surface-variant">
                  {t('studytime.thisWeek')}
                </Text>
                <View className="flex-row items-baseline gap-1.5">
                  <Text variant="display-hero" weight="900" style={{ fontSize: 30, lineHeight: 36, letterSpacing: 0 }}>
                    {formatDuration(week)}
                  </Text>
                  <Text variant="body-sm" className="text-on-surface-variant">
                    {t('studytime.ofGoal', { goal: formatDuration(weeklyGoal) })}
                  </Text>
                </View>
              </View>
              <View className="flex-row items-center gap-1.5 rounded-full bg-secondary-fixed px-3 py-1.5">
                <Icon name="local_fire_department" size={18} color={colors.secondary} />
                <Text variant="label-md" weight="800" className="text-on-secondary-fixed">
                  {streak === 0 ? t('studytime.noStreak') : streak === 1 ? t('studytime.streakOne') : t('studytime.streakMany', { n: streak })}
                </Text>
              </View>
            </View>
            <ProgressBar value={goalPercent(week, weeklyGoal)} height={10} />
            <View className="flex-row items-center justify-between pt-1">
              <Text variant="label-md" weight="700">
                {t('studytime.weeklyGoal')}
              </Text>
              <View className="flex-row items-center gap-2">
                <StepButton icon="remove" label={t('studytime.goalLess')} disabled={weeklyGoal <= GOAL_STEP} onPress={() => setWeeklyGoal(weeklyGoal - GOAL_STEP)} />
                <Text variant="label-lg" weight="800" className="min-w-[56px] text-center">
                  {formatDuration(weeklyGoal)}
                </Text>
                <StepButton icon="add" label={t('studytime.goalMore')} onPress={() => setWeeklyGoal(weeklyGoal + GOAL_STEP)} />
              </View>
            </View>
          </Surface>
        </Reveal>

        {/* Last week: how it went against the goal and the week before */}
        {hasReport(report) ? (
          <Reveal index={1}>
            <Surface className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
              <View className="flex-row items-start justify-between">
                <View>
                  <Text variant="headline-sm">{t('studytime.lastWeek')}</Text>
                  <Text variant="body-sm" className="text-on-surface-variant">
                    {report.changePercent === null ? t('studytime.noWeekBefore') : report.changePercent === 0 ? t('studytime.sameAsBefore') : t(report.changePercent > 0 ? 'studytime.upBy' : 'studytime.downBy', { n: Math.abs(report.changePercent) })}
                  </Text>
                </View>
                <View className={`flex-row items-center gap-1 rounded-full px-2.5 py-1 ${report.goalMet ? 'bg-tertiary-fixed' : 'bg-surface-container'}`}>
                  <Icon name={report.goalMet ? 'check_circle' : 'flag'} size={14} color={report.goalMet ? colors.tertiary : colors['on-surface-variant']} />
                  <Text variant="label-sm" weight="800" style={{ color: report.goalMet ? colors.tertiary : colors['on-surface-variant'] }}>
                    {report.goalMet ? t('studytime.goalMet') : t('studytime.goalMissed')}
                  </Text>
                </View>
              </View>
              <View className="flex-row items-end justify-between" style={{ height: 64 }}>
                {report.days.map((m, i) => {
                  const high = Math.max(...report.days, 1);
                  return (
                    <View key={i} className="flex-1 items-center justify-end gap-1">
                      <View style={{ width: 14, height: Math.max(4, Math.round((m / high) * 44)), borderRadius: 4, backgroundColor: m > 0 ? colors.primary : colors['surface-container-high'] }} />
                      <Text variant="label-sm" className="text-outline">
                        {weekdays[i].slice(0, 1).toUpperCase()}
                      </Text>
                    </View>
                  );
                })}
              </View>
              <View className="flex-row justify-between">
                <Text variant="label-md" weight="800">
                  {formatDuration(report.total)}
                </Text>
                <Text variant="label-md" className="text-on-surface-variant">
                  {t('studytime.daysActive', { n: report.activeDays })}
                  {report.best ? ` · ${t('studytime.bestOn', { day: dayName(report.best.key, { weekday: 'long' }), time: formatDuration(report.best.minutes) })}` : ''}
                </Text>
              </View>
            </Surface>
          </Reveal>
        ) : null}

        {/* The heat map: six months, one square a day */}
        <Reveal index={1}>
          <Surface className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
            <View className="flex-row items-center justify-between">
              <Text variant="headline-sm">{t('studytime.heatTitle')}</Text>
              <View className="flex-row items-center gap-1">
                <Text variant="label-sm" className="text-outline">
                  {t('studytime.less')}
                </Text>
                {([0, 1, 2, 3, 4] as const).map((l) => (
                  <View key={l} style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: HEAT[l] }} />
                ))}
                <Text variant="label-sm" className="text-outline">
                  {t('studytime.more')}
                </Text>
              </View>
            </View>
            <View style={{ height: 14 }}>
              {/* A month that starts fewer than 3 weeks before the next has no room for its name: it is left out. The labels sit on a
                  fixed grid, so they keep their size whatever the phone's font setting. */}
              {map.months.filter((m, i) => (map.months[i + 1]?.column ?? Infinity) - m.column >= 3).map((m) => (
                <Text key={`${m.year}-${m.month}`} variant="label-sm" maxFontSizeMultiplier={1} className="text-outline" style={{ position: 'absolute', left: m.column * (cell + GAP) }}>
                  {new Date(m.year, m.month, 1).toLocaleDateString(locale, { month: 'short' })}
                </Text>
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: GAP }}>
              {map.columns.map((column, c) => (
                <View key={c} style={{ gap: GAP }}>
                  {column.map((d) => (
                    <Pressable
                      key={d.key}
                      accessibilityRole="button"
                      accessibilityLabel={d.minutes > 0 ? t('studytime.dayMinutes', { day: dayName(d.key, { day: 'numeric', month: 'long' }), time: formatDuration(d.minutes) }) : t('studytime.dayNone', { day: dayName(d.key, { day: 'numeric', month: 'long' }) })}
                      accessibilityState={{ selected: d.key === selected, disabled: d.future }}
                      disabled={d.future}
                      onPress={() => pick(d.key)}
                      style={{
                        width: cell,
                        height: cell,
                        borderRadius: Math.max(2, Math.round(cell / 4)),
                        backgroundColor: HEAT[d.level],
                        opacity: d.future ? 0.35 : 1,
                        borderWidth: d.key === selected ? 2 : 0,
                        borderColor: colors['on-surface'],
                      }}
                    />
                  ))}
                </View>
              ))}
            </View>
          </Surface>
        </Reveal>

        {/* Totals */}
        <Reveal index={2} className="flex-row gap-space-sm">
          <Tile label={t('studytime.total')} value={formatDuration(sum.totalMinutes)} />
          <Tile label={t('studytime.activeDays')} value={String(sum.activeDays)} />
          <Tile label={t('studytime.bestDay')} value={sum.best ? formatDuration(sum.best.minutes) : '–'} />
        </Reveal>

        {/* The month calendar */}
        <Reveal index={3}>
          <Surface className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
            <View className="flex-row items-center justify-between">
              <Text variant="headline-sm" accessibilityRole="header">
                {new Date(shown.year, shown.month, 1).toLocaleDateString(locale, { month: 'long', year: 'numeric' })}
              </Text>
              <View className="flex-row items-center gap-2">
                <StepButton icon="chevron_left" label={t('studytime.prevMonth')} onPress={() => setShown((s) => shiftMonth(s.year, s.month, -1))} />
                <StepButton icon="chevron_right" label={t('studytime.nextMonth')} onPress={() => setShown((s) => shiftMonth(s.year, s.month, 1))} />
              </View>
            </View>
            <View className="flex-row">
              {weekdays.map((w, i) => (
                <Text key={i} variant="label-sm" className="flex-1 text-center text-outline">
                  {w}
                </Text>
              ))}
            </View>
            {grid.map((weekRow, r) => (
              <View key={r} className="flex-row">
                {weekRow.map((c) => {
                  const minutes = byDay[c.key] ?? 0;
                  const isSelected = c.key === selected;
                  const isToday = c.key === today;
                  return (
                    <View key={c.key} className="flex-1 items-center py-0.5">
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={minutes > 0 ? t('studytime.dayMinutes', { day: dayName(c.key, { day: 'numeric', month: 'long' }), time: formatDuration(minutes) }) : t('studytime.dayNone', { day: dayName(c.key, { day: 'numeric', month: 'long' }) })}
                        accessibilityState={{ selected: isSelected }}
                        onPress={() => pick(c.key)}
                        className="h-11 w-11 items-center justify-center rounded-xl"
                        style={{
                          backgroundColor: isSelected ? colors.primary : minutes > 0 ? `${colors.primary}22` : 'transparent',
                          borderWidth: isToday && !isSelected ? 2 : 0,
                          borderColor: colors.primary,
                          opacity: c.inMonth ? 1 : 0.35,
                        }}
                      >
                        <Text variant="label-lg" weight={minutes > 0 || isToday ? '800' : '500'} style={{ color: isSelected ? colors['on-primary'] : colors['on-surface'] }}>
                          {c.day}
                        </Text>
                        {minutes > 0 ? <View style={{ position: 'absolute', bottom: 4, width: 4, height: 4, borderRadius: 2, backgroundColor: isSelected ? colors['on-primary'] : colors.primary }} /> : null}
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            ))}
          </Surface>
        </Reveal>

        {/* The chosen day */}
        <Reveal index={4}>
          <Surface className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
            <View className="flex-row items-center justify-between">
              <View className="flex-1">
                <Text variant="headline-sm">{selected === today ? dayName(selected, { weekday: 'long' }) : dayName(selected, { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
                <Text variant="body-sm" className="text-on-surface-variant">
                  {future ? t('studytime.future') : selMinutes > 0 ? `${t('studytime.studied')}: ${formatDuration(selMinutes)}` : t('studytime.nothing')}
                </Text>
              </View>
              {selMinutes > 0 ? (
                <Pressable accessibilityRole="button" onPress={() => setMinutes(selected, 0)} hitSlop={8} className="min-h-[36px] justify-center">
                  <Text variant="label-md" className="text-on-surface-variant">
                    {t('studytime.clearTime')}
                  </Text>
                </Pressable>
              ) : null}
            </View>
            {facts.length > 0 ? (
              <View className="flex-row flex-wrap gap-1.5">
                {facts.map((f) => (
                  <View key={String(f)} className="rounded-full bg-surface-container px-2.5 py-1">
                    <Text variant="label-sm" weight="700">
                      {f}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
            {future ? null : (
              <>
                <Text variant="label-md" weight="700" className="pt-1">
                  {t('studytime.addTime')}
                </Text>
                <View className="flex-row gap-2">
                  {[15, 30, 60].map((m) => (
                    <Pressable
                      key={m}
                      accessibilityRole="button"
                      accessibilityLabel={`+${formatDuration(m)}`}
                      disabled={selMinutes >= MAX_DAY_MINUTES}
                      onPress={() => {
                        haptic.tap();
                        setMinutes(selected, selMinutes + m);
                      }}
                      className="h-10 flex-1 items-center justify-center rounded-full bg-primary-fixed"
                    >
                      <Text variant="label-md" weight="800" className="text-primary">
                        +{formatDuration(m)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <TextInput maxFontSizeMultiplier={FONT_SCALE_CAP.input}
                  key={selected}
                  defaultValue={sel?.note ?? ''}
                  onEndEditing={(e) => setNote(selected, e.nativeEvent.text)}
                  maxLength={MAX_NOTE}
                  multiline
                  placeholder={t('studytime.notePlaceholder')}
                  placeholderTextColor={colors.outline}
                  className="rounded-xl bg-surface-container-low px-3.5 py-3 text-on-surface"
                  style={{ ...INPUT_FONT, minHeight: 56 }}
                />
              </>
            )}
          </Surface>
        </Reveal>

        <Text variant="body-sm" className="px-1 text-center text-on-surface-variant">
          {t('studytime.howCounted')}
        </Text>
      </View>
    </Screen>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <Surface className="flex-1 items-center rounded-xl bg-surface-container-lowest px-2 py-space-sm">
      <Text variant="headline-sm" weight="900">
        {value}
      </Text>
      <Text variant="label-sm" className="text-on-surface-variant">
        {label}
      </Text>
    </Surface>
  );
}

function StepButton({ icon, label, onPress, disabled = false }: { icon: string; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      hitSlop={6}
      className="h-9 w-9 items-center justify-center rounded-full bg-surface-container"
      style={{ opacity: disabled ? 0.4 : 1 }}
    >
      <Icon name={icon} size={20} color={colors['on-surface']} />
    </Pressable>
  );
}
