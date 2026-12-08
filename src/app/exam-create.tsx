import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { getSubject } from '@/academic';
import { subjectArt } from '@/academic/subject-art';
import { images } from '@/assets';
import { StateCard } from '@/components/hnd/HndUi';
import { Btn, Chip, Col, Foot, Hdr, Ico, K, KCard, Ms, Note, Row, Seg, T, kp } from '@/components/kit';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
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
 * many questions and how long. The server plans and writes it (src/exams/writer.ts); the next screen follows the writing.
 */

const COUNTS = [10, 20, 40] as const;
const MAX_TOPICS = 3;
/** Time choices, in minutes per question. */
const PACES = [1, 2, 3] as const;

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
  const minutes = Math.min(180, Math.max(5, count * pace));
  const batches = Math.ceil(count / 5);
  const spread = kind === 'mock' ? Math.min(batches, list.length || batches) : chosen.length;
  const ready = !!subject && (kind === 'mock' || chosen.length > 0) && !busy;

  const toggleTopic = (id: string) => {
    haptic.select();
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
  if (!subject) {
    return (
      <Screen tabBar={false}>
        <Hdr inset={false} title={t('exams.createTitle')} onBack={back} />
        <View style={{ paddingHorizontal: 16 }}>
          <StateCard image={images.thinking} title={t('exams.noSubjects')} action={t('exams.backToExams')} onAction={back} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen tabBar={false} bottomPad={24} footer={<Foot><Btn tone={ready ? 'gold' : 'off'} disabled={!ready} icon="auto_awesome" label={busy ? t('library.loading') : t('exams.writeIt')} onPress={() => void write()} /></Foot>}>
      <Hdr inset={false} title={t('exams.createTitle')} onBack={back} />
      <View style={{ paddingHorizontal: 16, gap: 20 }}>
        <Row gap={12}>
          <Col gap={4} f1>
            <T k="h1" accessibilityRole="header">
              {t('xc.title')}
            </T>
            <T k="sm" color={p.sub}>
              {t('xc.sub')}
            </T>
          </Col>
          <Image source={images.exam} contentFit="contain" style={{ width: 84, height: 84 }} accessibilityLabel="Professor Ollie with an exam paper" />
        </Row>

        {subjects.length > 1 ? (
          <Section n={1} title={t('exams.stepSubject')}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
              {subjects.map((s) => (
                <Chip
                  key={s.subjectId}
                  icon={getSubject(s.subjectId)?.icon}
                  art={subjectArt(s.subjectId)}
                  label={s.name}
                  on={s.subjectId === subjectId}
                  onPress={() => {
                    setSubjectId(s.subjectId);
                    setChosen([]);
                  }}
                />
              ))}
            </ScrollView>
          </Section>
        ) : (
          <T k="h2" accessibilityRole="header">
            {subject.name}
          </T>
        )}

        <Section n={subjects.length > 1 ? 2 : 1} title={t('exams.stepType')}>
          <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
            <Choice on={kind === 'mock'} icon="workspace_premium" art="plan-exam" tone="blue" title={t('exams.kindMock')} body={t('exams.kindMockBody')} onPress={() => setKind('mock')} />
            <Choice on={kind === 'topics'} icon="target" art="icon-syllabus" tone="violet" title={t('exams.kindTopics')} body={t('exams.kindTopicsBody', { n: MAX_TOPICS })} onPress={() => setKind('topics')} />
          </View>
        </Section>

        {kind === 'topics' ? (
          <Section n={0} title={t('exams.stepTopics', { n: chosen.length, max: MAX_TOPICS })}>
            {topics?.key !== topicsKey ? (
              <T k="sm" color={p.sub}>
                {t('library.loading')}
              </T>
            ) : topics.failed ? (
              <T k="sm" color={p.sub}>
                {t('exams.topicsOffline')}
              </T>
            ) : (
              <Row gap={8} wrap>
                {list.map((x) => (
                  <Chip key={x.id} label={x.title} on={chosen.includes(x.id)} onPress={() => toggleTopic(x.id)} />
                ))}
              </Row>
            )}
          </Section>
        ) : null}

        <Section n={subjects.length > 1 ? 3 : 2} title={t('exams.stepCount')}>
          <Seg accessibilityLabel={t('exams.stepCount')} value={String(count)} onChange={(v) => setCount(Number(v))} items={COUNTS.map((n) => ({ key: String(n), label: String(n) }))} />
        </Section>

        <Section n={subjects.length > 1 ? 4 : 3} title={t('exams.stepTime')}>
          <Seg accessibilityLabel={t('exams.stepTime')} value={String(pace)} onChange={(v) => setPace(Number(v))} items={PACES.map((x) => ({ key: String(x), label: t('exams.minutes', { n: Math.min(180, Math.max(5, count * x)) }) }))} />
        </Section>

        <KCard bg={p.violetBg} borderColor={K.violet} lipColor={K.violet} style={{ gap: 10 }}>
          <Row gap={10}>
            <Image source={images.tutorAvatar} contentFit="cover" style={{ width: 44, height: 44, borderRadius: 22 }} accessibilityIgnoresInvertColors />
            <T k="h3" color={p.violetInk} style={{ flex: 1 }}>
              {t('exams.planTitle')}
            </T>
          </Row>
          <T k="b" color={p.violetInk}>
            {kind === 'mock' ? t('exams.planMock', { n: count, k: spread, m: minutes }) : t('exams.planTopics', { n: count, k: chosen.length, m: minutes })}
          </T>
        </KCard>

        {!premium ? <Note icon="redeem" iconColor={p.primary}>{t('exams.planFree')}</Note> : null}
      </View>
    </Screen>
  );
}

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <Col gap={10}>
      <Row gap={8}>
        {n > 0 ? (
          <Ico size="sm" round fill="blue">
            <T k="lbl" color="#ffffff">
              {n}
            </T>
          </Ico>
        ) : null}
        <T k="h3" accessibilityRole="header">
          {title}
        </T>
      </Row>
      {children}
    </Col>
  );
}

function Choice({ on, icon, art, tone, title, body, onPress }: { on: boolean; icon: string; art?: ArtName; tone: 'blue' | 'violet'; title: string; body: string; onPress: () => void }) {
  const p = kp();
  return (
    <KCard sel={on} onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${title}. ${body}`}>
      <Row gap={12}>
        {art ? <ArtIcon name={art} size={44} /> : <Ico tone={tone} fill={on ? 'blue' : undefined} icon={icon} iconFill={on} />}
        <Col f1>
          <T w="800">{title}</T>
          <T k="sm" color={p.sub}>
            {body}
          </T>
        </Col>
        <Ms name={on ? 'check_circle' : 'radio_button_unchecked'} color={on ? p.primary : p.mute} fill={on} />
      </Row>
    </KCard>
  );
}
