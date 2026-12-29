import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Bar, Col, K, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard } from '@/components/kit/SoftParts';
import { band, MIN_SESSIONS, type Evidence, type Readiness } from '@/exam-centre/readiness';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useSettingsStore } from '@/store/settings';
import { isDark } from '@/theme';

import { PartHead, RowCard, SoftRow, SubjectPic, Tag, type TagTone } from './ExamParts';

/** The Progress part of the Exam Centre (canvas "BoshPlus Exams redesign"): readiness by subject, the last exams and the week. */

const BAND: Record<ReturnType<typeof band>, { bar: string; tag: TagTone }> = { strong: { bar: '#22c55e', tag: 'mint' }, getting: { bar: K.gold, tag: 'amber' }, weak: { bar: '#ff4d6d', tag: 'rose' } };

/** The quieter bars of a chart: every one but the newest. */
const pale = () => (isDark() ? '#51438f' : '#c9bbff');

/** One subject: where it stands, its number, and the topic to work on. Opens a new paper in it. */
export function SubjectReadiness({ r, first, onTakeExam }: { r: Readiness; first: boolean; onTakeExam: () => void }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const b = r.score === null ? null : band(r.score);
  const left = Math.max(1, MIN_SESSIONS - r.sessions);
  const line = r.score === null ? (r.sessions === 0 ? t('progress.noneYet') : left === 1 ? t('progress.oneMore') : t('progress.moreNeeded', { n: left })) : b !== 'strong' && r.weakest ? t('xn.workOn', { topic: r.weakest.topic }) : null;
  // A long name keeps its line, with where it stands below it.
  const long = r.name.length > 16;
  const where = b ? t(`xn.band.${b}`) : t('xn.band.none');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[r.name, r.score === null ? null : t('progress.readinessA11y', { n: r.score }), where, line, t('progress.takeExam')].filter(Boolean).join('. ')}
      onPress={() => {
        haptic.tap();
        onTakeExam();
      }}
    >
      {({ pressed }) => (
        <View style={{ paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: first ? 0 : 1, borderTopColor: s.line, opacity: pressed ? 0.6 : 1 }}>
          <SubjectPic subjectId={r.subjectId} name={r.name} size={40} />
          <Col gap={6} f1>
            <View style={{ flexDirection: long ? 'column' : 'row', gap: long ? 4 : 8 }}>
              <T size={16} lh={21} w="900" numberOfLines={2} style={{ flex: long ? undefined : 1 }}>
                {r.name}
              </T>
              <Tag small tone={b ? BAND[b].tag : 'lilac'} label={where} />
            </View>
            {b ? <Bar value={r.score as number} color={BAND[b].bar} track={s.track} /> : null}
            {line ? (
              <T size={13} lh={18} w="600" color={p.sub}>
                {line}
              </T>
            ) : null}
          </Col>
          {r.score === null ? null : (
            <T size={18} lh={24} w="900" style={{ minWidth: 44, textAlign: 'right' }} maxFontSizeMultiplier={1.1}>
              {`${r.score}%`}
            </T>
          )}
        </View>
      )}
    </Pressable>
  );
}

const pctOf = (e: Evidence) => Math.round((e.right / Math.max(1, e.total)) * 100);
const nameOf = (e: Evidence) => (e.label ?? '').split(' · ')[0];
const SHOWN = 5;

/** The last exams handed in as bars, oldest first, and all of them as a list on request. Each opens its marked paper. */
export function RecentExams({ exams, now }: { exams: Evidence[]; now: number }) {
  const t = useT();
  const router = useRouter();
  const p = kp();
  const [all, setAll] = useState(false);
  const chart = exams.slice(0, SHOWN).reverse();
  // One exam is not a chart: it goes straight to the list.
  const listed = all || exams.length === 1;
  const open = (e: Evidence) => e.clientId && router.push({ pathname: '/exam-results', params: { attempt: e.clientId } });
  const when = (at: number) => {
    const days = Math.floor((now - at) / 86_400_000);
    return days <= 0 ? t('progress.today') : days === 1 ? t('progress.yesterday') : t('progress.daysAgo', { n: days });
  };
  return (
    <Col gap={10}>
      <PartHead title={exams.length === 1 ? t('xn.lastExam') : t('xn.lastExams', { n: chart.length })} link={exams.length === 1 ? undefined : t(all ? 'xn.showLess' : 'exams.seeAll')} onLink={() => setAll((v) => !v)} />
      {exams.length > 1 ? (
        <SoftCard style={{ paddingVertical: 14, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'flex-end', gap: 4 }}>
          {chart.map((e, i) => {
            const pct = pctOf(e);
            const newest = i === chart.length - 1;
            return (
              <Pressable key={e.clientId ?? i} accessibilityRole="button" accessibilityLabel={`${e.label}. ${pct}%. ${when(e.at)}`} onPress={() => open(e)} style={{ flex: 1, minWidth: 0 }}>
                {({ pressed }) => (
                  <View style={{ alignItems: 'center', gap: 4, opacity: pressed ? 0.6 : 1 }}>
                    <T size={14} lh={18} w="900" maxFontSizeMultiplier={1.1}>
                      {`${pct}%`}
                    </T>
                    <View style={{ width: 34, height: Math.max(8, Math.round(pct * 0.5)), borderTopLeftRadius: 10, borderTopRightRadius: 10, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: newest ? K.violet : pale() }} />
                    <SubjectPic subjectId={e.subjectId} name={nameOf(e)} size={26} />
                  </View>
                )}
              </Pressable>
            );
          })}
        </SoftCard>
      ) : null}
      {listed ? (
        <RowCard>
          {exams.map((e, i) => (
            <SoftRow
              key={e.clientId ?? i}
              first={i === 0}
              pic={<SubjectPic subjectId={e.subjectId} name={nameOf(e)} size={36} />}
              title={e.label ?? ''}
              sub={t('ec.marks', { right: e.right, total: e.total, when: when(e.at) })}
              accessibilityLabel={`${e.label}. ${pctOf(e)}%. ${when(e.at)}`}
              end={
                <T size={16} lh={21} w="900" color={p.text}>
                  {`${pctOf(e)}%`}
                </T>
              }
              onPress={() => open(e)}
            />
          ))}
        </RowCard>
      ) : null}
    </Col>
  );
}

/** The last seven days of questions answered. */
export function WeekChart({ days }: { days: { day: string; questions: number }[] }) {
  const t = useT();
  const p = kp();
  const s = soft();
  // The day's name follows the app's language, not the phone's.
  const language = useSettingsStore((st) => st.language);
  const max = Math.max(10, ...days.map((d) => d.questions));
  const total = days.reduce((n, d) => n + d.questions, 0);
  const best = days.reduce((a, d) => (d.questions > a.questions ? d : a), days[0]);
  const at = (d: { day: string }) => new Date(`${d.day}T12:00:00`);
  return (
    <Col gap={10}>
      <PartHead title={t('progress.thisWeek')} />
      <SoftCard style={{ gap: 12 }}>
        <View accessible accessibilityRole="image" accessibilityLabel={t('progress.weekA11y', { list: days.map((d) => d.questions).join(', ') })} style={{ height: 96, flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          {days.map((d, i) => {
            const today = i === days.length - 1;
            return (
              <View key={d.day} style={{ flex: 1, gap: 4, alignItems: 'stretch' }}>
                <View style={{ height: d.questions ? Math.max(8, Math.round((d.questions / max) * 72)) : 6, borderRadius: 8, backgroundColor: !d.questions ? s.track : today ? K.violet : pale() }} />
                <T k="tag" center color={today ? s.ink : p.sub} maxFontSizeMultiplier={1.1}>
                  {at(d).toLocaleDateString(language, { weekday: 'narrow' })}
                </T>
              </View>
            );
          })}
        </View>
        <T size={14} lh={20} w="600" color={p.sub}>
          {t('ec.weekTotal', { n: total })}
          {best && best.questions > 0 ? ` ${t('ec.weekBest', { day: at(best).toLocaleDateString(language, { weekday: 'long' }) })}` : ''}
        </T>
      </SoftCard>
    </Col>
  );
}

/** The honest note under the readiness list. */
export function GuideNote() {
  const t = useT();
  return (
    <T size={14} lh={20} w="600" color={kp().sub} style={{ marginHorizontal: 2 }}>
      {t('xn.guide')}
    </T>
  );
}
