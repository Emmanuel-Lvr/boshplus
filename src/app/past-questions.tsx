import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { PaperCard } from '@/components/game/PaperCard';
import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { exams, paperSubjects, papersFor, type ExamId } from '@/data/past-questions';
import { usePapersStore } from '@/store/papers';
import { colors, game, shadowSm, subjects } from '@/theme';

export default function PastQuestionsScreen() {
  const router = useRouter();
  const best = usePapersStore((s) => s.best);
  const [exam, setExam] = useState<ExamId>('gce-al');
  const examSubjects = useMemo(() => paperSubjects.filter((s) => s.exam === exam), [exam]);
  const [subjectId, setSubjectId] = useState(examSubjects[0].id);

  const changeExam = (id: ExamId) => {
    setExam(id);
    setSubjectId(paperSubjects.find((s) => s.exam === id)!.id);
  };

  const subject = paperSubjects.find((s) => s.id === subjectId) ?? examSubjects[0];
  const papers = papersFor(subject.id);
  const accent = subjects[subject.key];
  const freeCount = papers.filter((p) => p.free).length;

  return (
    <Screen
      tabBar={false}
      headerPadding={8}
      header={<FlowHeader title="Past Questions" />}
      bottomPad={24}
      belowHeader={
        <View className="gap-space-sm px-gutter pb-space-sm pt-space-xs" style={{ backgroundColor: 'rgba(252,248,255,0.95)', boxShadow: shadowSm }}>
          <View className="flex-row gap-1 rounded-full bg-surface-container p-1" accessibilityRole="tablist">
            {exams.map((e) => {
              const on = e.id === exam;
              return (
                <Pressable
                  key={e.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  onPress={() => changeExam(e.id)}
                  className="flex-1 items-center justify-center rounded-full py-2"
                  style={{ backgroundColor: on ? colors['surface-container-lowest'] : 'transparent', boxShadow: on ? shadowSm : undefined }}
                >
                  <Text variant="label-md" style={{ color: on ? colors.primary : colors['on-surface-variant'] }}>
                    {e.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
            {examSubjects.map((s) => {
              const on = s.id === subject.id;
              const c = subjects[s.key];
              return (
                <Pressable
                  key={s.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => setSubjectId(s.id)}
                  className="h-9 flex-row items-center gap-1.5 rounded-full px-3.5"
                  style={{ backgroundColor: on ? c.color : colors['surface-container-lowest'], borderWidth: on ? 0 : 2, borderColor: game.line }}
                >
                  <Icon name={s.icon} size={16} color={on ? '#ffffff' : c.color} />
                  <Text variant="label-md" style={{ color: on ? '#ffffff' : game['ink-muted'] }}>
                    {s.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      }
    >
      <View className="gap-space-md px-gutter pt-space-md">
        <View>
          <Text variant="headline-lg-mobile">{subject.name}</Text>
          <Text variant="body-sm" className="mt-0.5 text-on-surface-variant">
            {exams.find((e) => e.id === exam)!.full} · {papers.length} papers
          </Text>
        </View>

        <View className="flex-row items-center gap-2.5 rounded-xl bg-surface-container-low p-space-sm" style={{ boxShadow: shadowSm }}>
          <View className="h-9 w-9 items-center justify-center rounded-lg" style={{ backgroundColor: `${accent.color}22` }}>
            <Icon name="history_edu" size={20} color={accent.edge} />
          </View>
          <Text variant="body-sm" className="flex-1 text-on-surface-variant">
            <Text variant="body-sm" weight="800" className="text-on-surface">
              {freeCount === 1 ? 'The latest paper is free.' : `${freeCount} papers are free.`}
            </Text>{' '}
            Unlock the full archive with Premium.
          </Text>
        </View>

        <View className="gap-3.5">
          {papers.map((paper, i) => (
            <PaperCard
              key={paper.id}
              paper={paper}
              subjectKey={subject.key}
              subjectName={subject.name}
              best={best[paper.id]}
              latest={i === 0}
              onPress={() => (paper.free ? router.push({ pathname: '/quiz', params: { paper: paper.id } }) : router.push('/paywall'))}
            />
          ))}
        </View>
      </View>
    </Screen>
  );
}
