import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { AnswerTile, type AnswerState } from '@/components/game/AnswerTile';
import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useQuestionBank } from '@/store/question-bank';
import { plain } from '@/widgets/extras';

const LETTERS = 'ABCD';

/**
 * Ollie's question of the day, opened from the home-screen widget. `q` is the saved question's id; `pick`, when the student tapped
 * an answer on the widget, is the answer they chose (0–3), which is checked straight away. Without `pick` they choose here.
 * Nothing is scored or saved: it is a quick check, and "Practise more" leads to the real quiz.
 */
export default function DailyQuestion() {
  const { q, pick } = useLocalSearchParams<{ q?: string; pick?: string }>();
  const router = useRouter();
  const t = useT();
  const banks = useQuestionBank((s) => s.banks);
  const question = useMemo(() => {
    for (const bank of Object.values(banks)) {
      const found = bank.questions.find((item) => item.id === q);
      if (found) return found;
    }
    return undefined;
  }, [banks, q]);
  const first = pick !== undefined && /^\d$/.test(pick) && question && Number(pick) < question.options.length ? Number(pick) : null;
  const [picked, setPicked] = useState<number | null>(first);
  const done = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (!question) {
    return (
      <Screen header={<FlowHeader title={t('dailyQ.title')} />} tabBar={false} bottomPad={32}>
        <View className="gap-space-lg px-margin pt-space-lg">
          <Text variant="body-lg">{t('dailyQ.missing')}</Text>
          <TactileButton label={t('dailyQ.done')} onPress={done} />
        </View>
      </Screen>
    );
  }

  const right = picked === question.correct;
  const stateFor = (i: number): AnswerState => (picked === null ? 'default' : i === question.correct ? 'correct' : i === picked ? 'incorrect' : 'default');
  const choose = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    if (i === question.correct) haptic.success();
    else haptic.tap();
  };

  return (
    <Screen header={<FlowHeader title={t('dailyQ.title')} />} tabBar={false} bottomPad={32}>
      <View className="gap-space-md px-margin pt-space-md">
        <Text variant="headline-sm">{plain(question.prompt)}</Text>
        {picked === null ? (
          <Text variant="body-sm" className="text-on-surface-variant">
            {t('dailyQ.pick')}
          </Text>
        ) : null}
        <View className="gap-space-sm">
          {question.options.map((option, i) => (
            <AnswerTile key={i} letter={LETTERS[i] ?? String(i + 1)} text={plain(option)} state={stateFor(i)} disabled={picked !== null} onPress={() => choose(i)} />
          ))}
        </View>
        {picked !== null ? (
          <View className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
            <Text variant="headline-sm">{right ? t('dailyQ.right') : t('dailyQ.wrong')}</Text>
            {!right ? <Text variant="body-md">{t('dailyQ.answer', { answer: `${LETTERS[question.correct]}, ${plain(question.options[question.correct])}` })}</Text> : null}
            {question.explanation ? (
              <Text variant="body-md" className="text-on-surface-variant">
                {plain(question.explanation)}
              </Text>
            ) : null}
          </View>
        ) : null}
        {picked !== null ? (
          <View className="gap-space-sm">
            <TactileButton label={t('dailyQ.more')} trailingIcon="arrow_forward" onPress={() => router.replace('/quiz')} />
            <TactileButton label={t('dailyQ.done')} tone="soft" onPress={done} />
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
