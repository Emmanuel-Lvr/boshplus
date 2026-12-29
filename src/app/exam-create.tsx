import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

import { images } from '@/assets';
import { Choice, Choices, QuietLine, SoftFoot, SoftState, SubjectPic, Tag, softPage } from '@/components/exam-centre/ExamParts';
import { Btn, Col, K, Rise, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Eyebrow, SoftChip, TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import type { PaperKind } from '@/exams/types';
import { newPaper } from '@/exams/writer';
import { useT } from '@/i18n';
import { ensureAiConsent } from '@/lib/consent';
import { haptic } from '@/lib/haptics';
import { fetchTopics } from '@/lib/practice';
import { paperSubjects } from '@/papers/write';
import { usePremium } from '@/premium/store';
import { useAcademicProfile } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';

/**
 * Asking Professor Ollie for a new exam: which subject, a full mock over the whole syllabus or a paper on chosen topics, how
 * many questions and how long. The card at the top is the paper so far, so every tap shows what it changed. The server plans and writes it (src/exams/writer.ts); the next screen follows the writing.
 */

const COUNTS = [10, 20, 40] as const;
const MAX_TOPICS = 3;
/** Time choices, in minutes per question. */
const PACES = [1, 2, 3] as const;
const SIDE_BY_SIDE = 3;

/** The writer takes papers of 5 to 180 minutes. */
const examMinutes = (count: number, pace: number) => Math.min(180, Math.max(5, count * pace));

interface TopicOption {
  id: string;
  title: string;
}

export default function ExamCreateScreen() {
  const t = useT();
  const router = useRouter();
  const params = useLocalSearchParams<{ subject?: string; topic?: string; count?: string }>();
  const profile = useAcademicProfile();
  const premium = usePremium();
  const subjects = useMemo(() => paperSubjects(profile), [profile]);
  const [subjectId, setSubjectId] = useState(() => subjects.find((s) => s.subjectId === params.subject)?.subjectId ?? subjects[0]?.subjectId ?? null);
  // Smart Revision and the Practice tab open this on one topic, often with a short paper.
  const [kind, setKind] = useState<PaperKind>(params.topic ? 'topics' : 'mock');
  const [count, setCount] = useState<number>(() => (COUNTS as readonly number[]).find((n) => String(n) === params.count) ?? 20);
  const [pace, setPace] = useState<number>(2);
  const [chosen, setChosen] = useState<string[]>([]);
  const [topics, setTopics] = useState<{ key: string; list: TopicOption[]; failed: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const subject = subjects.find((s) => s.subjectId === subjectId);
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/past-questions'));

  // The syllabus topics, for a topic paper.
  const topicsKey = subject?.group ?? '';
  useEffect(() => {
    if (!topicsKey) return;
    let live = true;
    fetchTopics(profile).then(
      (groups) => {
        if (!live) return;
        const list = (groups.find((g) => g.id === topicsKey)?.topics ?? []).map((x) => ({ id: x.id, title: x.title }));
        setTopics({ key: topicsKey, list, failed: false });
        // A topic named in the link is chosen for the student (matched by its name, as results and drills know it).
        const wanted = params.topic?.trim().toLowerCase();
        const match = wanted ? list.find((x) => x.title.trim().toLowerCase() === wanted) : undefined;
        if (match) setChosen((c) => (c.length ? c : [match.id]));
      },
      () => live && setTopics({ key: topicsKey, list: [], failed: true }),
    );
    return () => {
      live = false;
    };
  }, [profile, topicsKey, params.topic]);

  const list = topics?.key === topicsKey ? topics.list : [];
  const named = list.filter((x) => chosen.includes(x.id)).map((x) => x.title);
  // Few subjects stand side by side; more scroll, with the one the screen opened on first.
  const [first] = useState(subjectId);
  const tiles = subjects.length > SIDE_BY_SIDE ? [...subjects].sort((a, b) => Number(b.subjectId === first) - Number(a.subjectId === first)) : subjects;
  const minutes = examMinutes(count, pace);
  const ready = !!subject && (kind === 'mock' || chosen.length > 0) && !busy;

  const toggleTopic = (id: string) => {
    setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= MAX_TOPICS ? c : [...c, id]));
  };

  const write = async () => {
    if (!subject || !ready) return;
    if (!(await ensureAiConsent())) return;
    setBusy(true);
    try {
      const job = await newPaper({ subjectId: subject.subjectId, kind, topics: kind === 'topics' ? chosen : [], count, minutes, language: useSettingsStore.getState().language }, subject.name);
      haptic.success();
      router.replace({ pathname: '/exam-writing', params: { job } });
    } finally {
      setBusy(false);
    }
  };

  const p = kp();
  const s = soft();
  if (!subject) {
    return (
      <Screen tabBar={false} background={s.page}>
        <TitleRow title={t('xn.makeOwn')} onBack={back} />
        <View style={{ paddingHorizontal: 16 }}>
          <SoftState image={images.thinking} title={t('exams.noSubjects')}>
            <Btn tone="violet" label={t('exams.backToExams')} onPress={back} />
          </SoftState>
        </View>
      </Screen>
    );
  }

  const pickSubject = (id: string) => {
    if (id === subjectId) return;
    setSubjectId(id);
    setChosen([]);
  };
  const tile = (x: (typeof subjects)[number]) => (
    <Choice key={x.subjectId} label={x.name} pic={<SubjectPic subjectId={x.subjectId} name={x.name} size={38} />} on={x.subjectId === subjectId} height={82} size={13} onPress={() => pickSubject(x.subjectId)} style={subjects.length > SIDE_BY_SIDE ? { width: 106 } : { flex: 1, minWidth: 0 }} />
  );

  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      {...softPage()}
      footer={
        <SoftFoot>
          <Btn tone={ready ? 'gold' : 'off'} disabled={!ready} trailingIcon="arrow_forward" label={busy ? t('library.loading') : t('xn.writeIt')} onPress={() => void write()} />
        </SoftFoot>
      }
    >
      <TitleRow title={t('xn.makeOwn')} onBack={back} />
      <View style={{ paddingHorizontal: 16, gap: 20 }}>
        <Rise>
          <View style={{ paddingVertical: 14, paddingLeft: 20, paddingRight: 14, borderRadius: 20, backgroundColor: p.card, overflow: 'hidden', gap: 9, marginBottom: 5, boxShadow: `0 5px 0 0 ${s.bigLip}` }}>
            <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 7, backgroundColor: K.violet }} />
            <Row gap={10} style={{ alignItems: 'flex-start' }}>
              <Col f1>
                <Eyebrow>{t('xn.yourPaper')}</Eyebrow>
                <T size={22} lh={28} w="900" accessibilityRole="header" style={{ marginTop: 2 }}>
                  {subject.name}
                </T>
                <T size={14} lh={20} w="700" color={p.sub}>
                  {kind === 'mock' ? t('xn.kindMock') : named.length ? named.join(' · ') : t('exams.kindTopicsBody', { n: MAX_TOPICS })}
                </T>
              </Col>
              <SubjectPic subjectId={subject.subjectId} name={subject.name} size={62} />
            </Row>
            <Row gap={6} wrap>
              <Tag label={t('xn.nQuestions', { n: count })} />
              <Tag art="ui-clock" label={t('exams.minutes', { n: minutes })} />
              <Tag art="ui-xp" tone="gold" label={t('xn.upToXp', { n: count * 10 })} />
            </Row>
          </View>
        </Rise>

        {subjects.length > 1 ? (
          <Section title={t('exams.stepSubject')}>
            {subjects.length > SIDE_BY_SIDE ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" accessibilityLabel={t('exams.stepSubject')} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
                {tiles.map(tile)}
              </ScrollView>
            ) : (
              <View accessibilityRole="radiogroup" accessibilityLabel={t('exams.stepSubject')} style={{ flexDirection: 'row', gap: 10 }}>
                {tiles.map(tile)}
              </View>
            )}
          </Section>
        ) : null}

        <Section title={t('xn.whatIsIn')}>
          <Choices
            label={t('xn.whatIsIn')}
            size={15}
            value={kind}
            onChange={setKind}
            items={[
              { key: 'mock', label: t('xn.kindMock') },
              { key: 'topics', label: t('exams.kindTopics') },
            ]}
          />
        </Section>

        {kind === 'topics' ? (
          <Section title={t('exams.stepTopics', { n: chosen.length, max: MAX_TOPICS })}>
            {topics?.key !== topicsKey ? (
              <T size={14} lh={20} w="600" color={p.sub} style={{ marginHorizontal: 2 }}>
                {t('library.loading')}
              </T>
            ) : topics.failed ? (
              <T size={14} lh={20} w="600" color={p.sub} style={{ marginHorizontal: 2 }}>
                {t('xn.topicsOffline')}
              </T>
            ) : (
              <Row gap={8} wrap>
                {list.map((x) => (
                  <SoftChip key={x.id} label={x.title} on={chosen.includes(x.id)} onPress={() => toggleTopic(x.id)} />
                ))}
              </Row>
            )}
          </Section>
        ) : null}

        <Section title={t('xn.howMany')}>
          <Choices label={t('xn.howMany')} value={count} onChange={setCount} items={COUNTS.map((n) => ({ key: n, label: String(n) }))} />
        </Section>

        <Section title={t('xn.timeEach')}>
          <Choices label={t('xn.timeEach')} value={pace} onChange={setPace} items={PACES.map((x) => ({ key: x, label: t('exams.minutes', { n: x }) }))} />
        </Section>

        <Col gap={10}>
          <QuietLine art="ui-done">{t('xn.checkedTwice')}</QuietLine>
          {!premium ? <QuietLine art="ui-crown">{t('exams.planFree')}</QuietLine> : null}
        </Col>
      </View>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Col gap={9}>
      <T size={17} lh={22} w="900" accessibilityRole="header" style={{ marginHorizontal: 2 }}>
        {title}
      </T>
      {children}
    </Col>
  );
}
