import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Chip, HndHeader, StateCard } from '@/components/hnd/HndUi';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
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
import { colors } from '@/theme';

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

  if (!subject) {
    return (
      <Screen tabBar={false} headerPadding={16} header={<HndHeader title={t('exams.createTitle')} subtitle={t('exams.title')} onBack={back} />}>
        <View className="px-margin pt-space-md">
          <StateCard image={images.thinking} title={t('exams.noSubjects')} action={t('exams.backToExams')} onAction={back} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen tabBar={false} headerPadding={16} header={<HndHeader title={t('exams.createTitle')} subtitle={t('exams.title')} onBack={back} />} bottomPad={24}>
      <View className="gap-space-md px-margin pt-space-md">
        {subjects.length > 1 ? (
          <Section title={t('exams.stepSubject')}>
            <View className="flex-row flex-wrap gap-2">
              {subjects.map((s) => (
                <Chip
                  key={s.subjectId}
                  label={s.name}
                  on={s.subjectId === subjectId}
                  onPress={() => {
                    setSubjectId(s.subjectId);
                    setChosen([]);
                  }}
                />
              ))}
            </View>
          </Section>
        ) : (
          <Text variant="headline-md" accessibilityRole="header">
            {subject.name}
          </Text>
        )}

        <Section title={t('exams.stepType')}>
          <View accessibilityRole="radiogroup" className="gap-2">
            <Choice on={kind === 'mock'} icon="assignment" title={t('exams.kindMock')} body={t('exams.kindMockBody')} onPress={() => setKind('mock')} />
            <Choice on={kind === 'topics'} icon="target" title={t('exams.kindTopics')} body={t('exams.kindTopicsBody', { n: MAX_TOPICS })} onPress={() => setKind('topics')} />
          </View>
        </Section>

        {kind === 'topics' ? (
          <Section title={t('exams.stepTopics', { n: chosen.length, max: MAX_TOPICS })}>
            {topics?.key !== topicsKey ? (
              <Text variant="body-sm" className="text-on-surface-variant">
                {t('library.loading')}
              </Text>
            ) : topics.failed ? (
              <Text variant="body-sm" className="text-on-surface-variant">
                {t('exams.topicsOffline')}
              </Text>
            ) : (
              <View className="flex-row flex-wrap gap-2">
                {list.map((x) => (
                  <Chip key={x.id} label={x.title} on={chosen.includes(x.id)} onPress={() => toggleTopic(x.id)} />
                ))}
              </View>
            )}
          </Section>
        ) : null}

        <Section title={t('exams.stepCount')}>
          <View className="flex-row gap-2">
            {COUNTS.map((n) => (
              <Segment key={n} on={n === count} label={String(n)} onPress={() => setCount(n)} />
            ))}
          </View>
        </Section>

        <Section title={t('exams.stepTime')}>
          <View className="flex-row gap-2">
            {PACES.map((p) => (
              <Segment key={p} on={p === pace} label={t('exams.minutes', { n: Math.min(180, Math.max(5, count * p)) })} onPress={() => setPace(p)} />
            ))}
          </View>
        </Section>

        <View className="flex-row items-start gap-3 rounded-2xl bg-surface-container-low p-space-md">
          <Icon name="auto_awesome" size={22} color={colors.tertiary} />
          <View className="min-w-0 flex-1 gap-1">
            <Text variant="body-md" weight="900">
              {t('exams.planTitle')}
            </Text>
            <Text variant="body-sm" className="text-on-surface-variant">
              {kind === 'mock' ? t('exams.planMock', { n: count, k: spread, m: minutes }) : t('exams.planTopics', { n: count, k: chosen.length, m: minutes })}
            </Text>
            {!premium ? (
              <Text variant="body-sm" className="text-on-surface-variant">
                {t('exams.planFree')}
              </Text>
            ) : null}
          </View>
        </View>

        <TactileButton label={busy ? t('library.loading') : t('exams.writeIt')} leadingIcon="edit_note" disabled={!ready} onPress={() => void write()} />
      </View>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="gap-2">
      <Text variant="label-md" weight="900" className="uppercase text-on-surface-variant" style={{ letterSpacing: 0.8 }} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

function Choice({ on, icon, title, body, onPress }: { on: boolean; icon: string; title: string; body: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      className="flex-row items-start gap-3 rounded-[20px] bg-surface-container-lowest p-space-md"
      style={{ borderWidth: 2, borderColor: on ? colors['primary-container'] : colors['surface-container-high'] }}
    >
      <Icon name={icon} size={24} color={on ? colors.primary : colors['on-surface-variant']} />
      <View className="min-w-0 flex-1">
        <Text variant="body-lg" weight="900">
          {title}
        </Text>
        <Text variant="body-sm" className="text-on-surface-variant">
          {body}
        </Text>
      </View>
      <Icon name={on ? 'radio_button_checked' : 'radio_button_unchecked'} size={22} color={on ? colors.primary : colors.outline} />
    </Pressable>
  );
}

function Segment({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      className="h-12 min-w-0 flex-1 items-center justify-center rounded-2xl"
      style={{ backgroundColor: on ? colors['primary-container'] : colors['surface-container'], boxShadow: on ? `0 3px 0 0 ${colors.primary}` : undefined }}
    >
      <Text variant="label-lg" weight="900" style={{ color: on ? '#ffffff' : colors['on-surface'] }}>
        {label}
      </Text>
    </Pressable>
  );
}
