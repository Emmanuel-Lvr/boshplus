import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { subjectArt } from '@/academic/subject-art';
import type { AcademicPath } from '@/academic/types';
import { getSubjectsForAcademicPath } from '@/academic/subjects';
import { officialSpecialtiesFor, specialtyTitle } from '@/academic/syllabus';
import { Btn, Chip, Foot, Hdr, K, KCard, KPill, Ms, Note, Row, SearchBox, Seg, T, kp } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { studioApi, StudioError, type LessonPlan } from '@/lessons/studio-api';
import { enqueue } from '@/lessons/studio-queue';
import { subjectTag } from '@/lessons/studio-labels';

type Level = AcademicPath;
const GCE = (l: Level) => l === 'GCE_OL' || l === 'GCE_AL';

/**
 * Plan a Subject (Lesson Studio): pick a GCE subject, or an HND/BTS programme (searchable: there are about 250), and a
 * language; see the lessons it needs grouped by syllabus topic or programme course (the ones the app already has are
 * marked and skipped), untick any, and write the rest. Writing goes on in the studio's queue while the app is open.
 */
export default function PlanSubject() {
  const router = useRouter();
  const p = kp();
  const [level, setLevel] = useState<Level>('GCE_AL');
  const [lang, setLang] = useState<'en' | 'fr'>('en');
  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [plan, setPlan] = useState<{ data?: LessonPlan; error?: string; loading?: boolean } | null>(null);
  const [skipped, setSkipped] = useState<Set<number>>(new Set());

  const [query, setQuery] = useState('');
  const subjects = GCE(level) ? getSubjectsForAcademicPath(level) : [];
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const programmes = GCE(level) ? [] : officialSpecialtiesFor(level).filter((s) => words.every((w) => `${specialtyTitle(s)} ${s.field}`.toLowerCase().includes(w)));

  const choose = (id: string) => {
    setSubjectId(id);
    setSkipped(new Set());
    setPlan({ loading: true });
    studioApi.plan(id, level).then(
      (data) => {
        setPlan({ data });
        // BTS programmes are written in French by the ministry: their lessons are French unless changed.
        setLang(data.lang ?? 'en');
      },
      (e) => setPlan({ error: e instanceof StudioError ? e.message : 'The plan could not be made. Please try again.' }),
    );
  };

  const lessons = plan?.data?.lessons ?? [];
  const chosen = lessons.filter((l) => !l.covered && !skipped.has(l.order));
  const units = [...new Set(lessons.map((l) => l.unit))];
  const covered = lessons.filter((l) => l.covered).length;

  const write = () => {
    if (!plan?.data || chosen.length === 0) return;
    const label = subjectTag(plan.data.subjectId);
    enqueue(chosen.map((l) => ({ subjectId: plan.data!.subjectId, path: plan.data!.path, lang, topic: l.topic, hint: l.hint, unit: l.unit, order: l.order, label })));
    router.back();
  };

  const toggle = (order: number) =>
    setSkipped((s) => {
      const next = new Set(s);
      if (next.has(order)) next.delete(order);
      else next.add(order);
      return next;
    });

  return (
    <Screen
      tabBar={false}
      footer={
        plan?.data ? (
          <Foot>
            <Btn icon="edit_note" label={`Write ${chosen.length} ${chosen.length === 1 ? 'Lesson' : 'Lessons'}`} disabled={chosen.length === 0} onPress={write} />
            <T k="sm" center color={p.sub} style={{ marginTop: 8 }}>
              About 2 minutes each. They wait in the studio for you to check.
            </T>
          </Foot>
        ) : undefined
      }
    >
      <Hdr inset={false} title="Plan a Subject" onBack={() => router.back()} />
      <View style={{ paddingHorizontal: 16, gap: 14, paddingBottom: 24 }}>
        <Seg
          items={[
            { key: 'GCE_OL' as const, label: 'O Level' },
            { key: 'GCE_AL' as const, label: 'A Level' },
            { key: 'HND' as const, label: 'HND' },
            { key: 'BTS' as const, label: 'BTS' },
          ]}
          value={level}
          onChange={(v) => {
            setLevel(v);
            setSubjectId(null);
            setPlan(null);
            setQuery('');
          }}
          accessibilityLabel="Level"
        />
        {GCE(level) ? (
          <Row gap={8} wrap>
            {subjects.map((s) => (
              <Chip key={s.id} label={s.name} icon={s.icon} art={subjectArt(s.id)} on={s.id === subjectId} onPress={() => choose(s.id)} />
            ))}
          </Row>
        ) : subjectId && plan?.data ? (
          <Chip label={plan.data.subject} icon="school" on onPress={() => (setSubjectId(null), setPlan(null))} accessibilityLabel={`${plan.data.subject}. Choose another programme`} />
        ) : (
          <>
            <SearchBox value={query} onChangeText={setQuery} placeholder={level === 'BTS' ? 'Search BTS programmes' : 'Search HND programmes'} accessibilityLabel="Search programmes" autoCorrect={false} />
            <KCard p0 style={{ overflow: 'hidden' }}>
              {programmes.slice(0, 40).map((s, i) => (
                <Pressable
                  key={s.id}
                  accessibilityRole="button"
                  onPress={() => choose(s.id)}
                  style={{ minHeight: 56, paddingHorizontal: 14, paddingVertical: 8, justifyContent: 'center', borderTopWidth: i ? 1 : 0, borderTopColor: p.line }}
                >
                  <T k="lbl" numberOfLines={2}>
                    {specialtyTitle(s)}
                  </T>
                  <T k="sm" color={p.sub} numberOfLines={1}>
                    {s.field}
                  </T>
                </Pressable>
              ))}
              {programmes.length > 40 ? (
                <T k="sm" color={p.sub} style={{ padding: 14 }}>{`${programmes.length - 40} more: type to narrow the list.`}</T>
              ) : null}
              {programmes.length === 0 ? (
                <T k="sm" color={p.sub} style={{ padding: 14 }}>
                  No programme matches.
                </T>
              ) : null}
            </KCard>
          </>
        )}
        <Seg
          items={[
            { key: 'en' as const, label: 'English' },
            { key: 'fr' as const, label: 'French' },
          ]}
          value={lang}
          onChange={setLang}
          accessibilityLabel="Language of the lessons"
        />

        {!subjectId ? <Note icon="info">{GCE(level) ? 'Pick a subject. Its syllabus is split into lessons; nothing is written until you tap Write.' : "Pick a programme. Each of its courses becomes a unit and each chapter a lesson; nothing is written until you tap Write."}</Note> : null}
        {plan?.loading ? (
          <View style={{ alignItems: 'center', gap: 10, paddingVertical: 32 }} accessibilityLiveRegion="polite">
            <ActivityIndicator color={K.blue} />
            <T k="sm" color={p.sub}>
              Reading the syllabus…
            </T>
          </View>
        ) : null}
        {plan?.error ? <Note icon="error">{plan.error}</Note> : null}

        {plan?.data ? (
          <>
            <T k="b" color={p.sub}>
              <T k="b" w="800">{`${chosen.length} new ${chosen.length === 1 ? 'lesson' : 'lessons'}`}</T>
              {` in ${units.length} ${GCE(level) ? (units.length === 1 ? 'topic' : 'topics') : units.length === 1 ? 'course' : 'courses'}.`}
              {covered ? ` ${covered} ${covered === 1 ? 'is' : 'are'} already in the app and will be skipped.` : ''}
            </T>
            {units.map((unit, ui) => (
              <KCard key={unit} style={{ gap: 2 }}>
                <T k="tag" color={p.sub}>{GCE(level) ? `Topic ${ui + 1} · ${unit}` : unit}</T>
                {lessons
                  .filter((l) => l.unit === unit)
                  .map((l) => {
                    const on = !l.covered && !skipped.has(l.order);
                    return (
                      <Pressable
                        key={l.order}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on, disabled: !!l.covered }}
                        accessibilityLabel={l.covered ? `${l.topic}, already in the app` : l.topic}
                        disabled={!!l.covered}
                        onPress={() => toggle(l.order)}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}
                      >
                        <Ms name={on ? 'check_box' : 'check_box_outline_blank'} fill={on} color={l.covered ? p.mute : K.blue} />
                        <T k="b" w="700" color={l.covered ? p.mute : p.text} style={{ flex: 1 }}>
                          {l.topic}
                        </T>
                        {l.covered ? <KPill upper label="In app" /> : null}
                      </Pressable>
                    );
                  })}
              </KCard>
            ))}
          </>
        ) : null}
      </View>
    </Screen>
  );
}
