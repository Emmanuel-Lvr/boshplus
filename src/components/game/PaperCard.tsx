import { Pressable, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Text } from '@/components/ui/Text';
import type { PaperResult } from '@/store/papers';
import { colors, game, subjects, type SubjectKey } from '@/theme';
import type { PastPaper } from '@/data/past-questions';

export interface PaperCardProps {
  paper: PastPaper;
  subjectKey: SubjectKey;
  subjectName: string;
  best?: PaperResult;
  /** Marks the newest year. */
  latest?: boolean;
  onPress: () => void;
}

const DIFFICULTY_COLOR = { Easy: '#16A34A', Medium: colors.secondary, Hard: colors.error } as const;

/** One past paper: year tile in the subject colour, meta, best score and a Start / Premium action. */
export function PaperCard({ paper, subjectKey, subjectName, best, latest, onPress }: PaperCardProps) {
  const subject = subjects[subjectKey];
  const locked = !paper.free;
  const pct = best ? Math.round((best.correct / best.total) * 100) : 0;

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${subjectName} ${paper.year} ${paper.title}${locked ? ', Premium' : ''}`} onPress={onPress}>
      {({ pressed }) => (
        <Card
          lip={colors['outline-variant']}
          radius={16}
          className="overflow-hidden p-space-md"
          style={{ transform: [{ translateY: pressed ? 4 : 0 }], boxShadow: pressed ? '0 0 0 0 transparent' : `0 4px 0 0 ${colors['outline-variant']}` }}
        >
          <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 6, backgroundColor: subject.color }} />
          <View className="flex-row items-center gap-3.5 pl-1">
            <View className="h-14 w-14 items-center justify-center rounded-xl" style={{ backgroundColor: `${subject.color}1f` }}>
              <Text variant="stats-counter" style={{ color: subject.edge, fontSize: 18, lineHeight: 22 }}>
                {paper.year}
              </Text>
              <Text variant="label-sm" weight="800" style={{ color: subject.edge, fontSize: 10, letterSpacing: 0.4 }}>
                PAPER {paper.paper}
              </Text>
            </View>

            <View className="min-w-0 flex-1">
              <View className="flex-row items-center gap-1.5">
                <Text variant="headline-sm" numberOfLines={1} className="shrink">
                  {paper.title}
                </Text>
                {latest ? (
                  <View className="rounded-full bg-secondary-container px-1.5 py-0.5">
                    <Text variant="label-sm" weight="900" className="text-on-secondary-container" style={{ fontSize: 9, letterSpacing: 0.4 }}>
                      LATEST
                    </Text>
                  </View>
                ) : null}
              </View>
              <View className="mt-1 flex-row flex-wrap items-center gap-x-3 gap-y-0.5">
                <View className="flex-row items-center gap-1">
                  <Icon name="quiz" size={14} color={colors['on-surface-variant']} />
                  <Text variant="label-sm" weight="600" className="text-on-surface-variant" style={{ letterSpacing: 0 }}>
                    {paper.questions.length} questions
                  </Text>
                </View>
                <View className="flex-row items-center gap-1">
                  <Icon name="schedule" size={14} color={colors['on-surface-variant']} />
                  <Text variant="label-sm" weight="600" className="text-on-surface-variant" style={{ letterSpacing: 0 }}>
                    {paper.durationMin} min
                  </Text>
                </View>
                <Text variant="label-sm" weight="800" style={{ color: DIFFICULTY_COLOR[paper.difficulty], letterSpacing: 0 }}>
                  {paper.difficulty}
                </Text>
              </View>
            </View>

            {locked ? (
              <View className="items-center rounded-full bg-secondary-container px-2.5 py-1.5" accessibilityElementsHidden>
                <Icon name="lock" size={16} color={colors['on-secondary-container']} />
                <Text variant="label-sm" weight="900" className="text-on-secondary-container" style={{ fontSize: 9, letterSpacing: 0.4 }}>
                  PREMIUM
                </Text>
              </View>
            ) : (
              <View className="h-10 w-10 items-center justify-center rounded-full bg-primary" style={{ boxShadow: `0 3px 0 0 ${colors['on-primary-fixed']}` }}>
                <Icon name="play_arrow" size={22} color={colors['on-primary']} />
              </View>
            )}
          </View>

          {best ? (
            <View className="mt-3 gap-1 pl-1">
              <View className="flex-row items-center justify-between">
                <Text variant="label-sm" weight="700" className="text-on-surface-variant" style={{ letterSpacing: 0 }}>
                  Best score
                </Text>
                <Text variant="label-sm" weight="800" style={{ color: pct >= 50 ? '#16A34A' : '#D66C00', letterSpacing: 0 }}>
                  {best.correct}/{best.total} · {pct}%
                </Text>
              </View>
              <ProgressBar value={pct} height={8} color={pct >= 50 ? '#22c55e' : game.orange} />
            </View>
          ) : null}
        </Card>
      )}
    </Pressable>
  );
}
