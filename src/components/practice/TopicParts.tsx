import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { bandFor, splitTitle, type TopicRecord } from '@/lib/topic-practice';
import { colors, shadowSm } from '@/theme';

const GREEN = '#16A34A';

/** The tint for a score: green when it was great, brand when good, a calm neutral otherwise (never a red mark on a topic card). */
export const bandColor = (score: number, total: number) => (bandFor(score, total) === 'great' ? GREEN : bandFor(score, total) === 'good' ? colors.primary : colors['on-surface-variant']);

/** One topic to practise: its name, what it covers, how the student did last time, and a play button. */
export function TopicCard({ title, hint, record, icon = 'play_arrow', onPress }: { title: string; hint?: string; record?: TopicRecord; icon?: string; onPress: () => void }) {
  const t = useT();
  const { area, name } = splitTitle(title);
  const tint = record ? bandColor(record.best, record.total) : colors.primary;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={record ? `${title}. ${t('practice.best', { score: `${record.best}/${record.total}` })}` : title} onPress={onPress}>
      {({ pressed }) => (
        <View
          className="flex-row items-center gap-3 rounded-2xl bg-surface-container-lowest p-3.5"
          style={{ transform: [{ translateY: pressed ? 2 : 0 }], boxShadow: pressed ? undefined : `0 3px 0 0 ${colors['outline-variant']}` }}
        >
          <View className="h-11 w-11 items-center justify-center rounded-xl" style={{ backgroundColor: `${tint}22` }}>
            <Icon name={icon} size={24} color={tint} />
          </View>
          <View className="min-w-0 flex-1 gap-0.5">
            {area ? (
              <Text variant="label-sm" weight="800" numberOfLines={1} className="uppercase tracking-wider" style={{ color: tint }}>
                {area}
              </Text>
            ) : null}
            <Text variant="label-lg" weight="800" numberOfLines={2}>
              {name}
            </Text>
            {hint ? (
              <Text variant="body-sm" className="text-on-surface-variant" numberOfLines={2}>
                {hint}
              </Text>
            ) : null}
          </View>
          {record ? (
            <View className="items-center rounded-full px-2.5 py-1" style={{ backgroundColor: `${tint}22` }}>
              <Text variant="label-sm" weight="800" style={{ color: tint }}>
                {record.best}/{record.total}
              </Text>
            </View>
          ) : (
            <View className="rounded-full bg-surface-container px-2 py-0.5">
              <Text variant="label-sm" weight="700" className="text-on-surface-variant">
                {t('practice.new')}
              </Text>
            </View>
          )}
        </View>
      )}
    </Pressable>
  );
}

/** A small fact about a set ("5 questions"), shown as a chip under the title. */
export function FactChip({ icon, label }: { icon: string; label: string }) {
  return (
    <View className="flex-row items-center gap-1 rounded-full bg-surface-container px-2.5 py-1">
      <Icon name={icon} size={14} color={colors.primary} />
      <Text variant="label-sm" weight="700" className="text-on-surface-variant">
        {label}
      </Text>
    </View>
  );
}

/** One dot a question: grey ahead, ringed now, green or red once answered. */
export function QuestionDots({ total, current, results }: { total: number; current: number; results: boolean[] }) {
  const t = useT();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={t('practice.question', { n: current + 1, total })} accessibilityValue={{ min: 0, max: total, now: results.length }} className="flex-row items-center gap-1.5">
      {Array.from({ length: total }, (_, i) => {
        const answered = i < results.length;
        const color = answered ? (results[i] ? GREEN : colors.error) : i === current ? colors.primary : colors['surface-container-highest'];
        return <View key={i} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: color, opacity: answered || i === current ? 1 : 0.7 }} />;
      })}
    </View>
  );
}

function Step({ icon, label, active }: { icon: string; label: string; active: boolean }) {
  return (
    <View className="flex-row items-center gap-2.5" style={{ opacity: active ? 1 : 0.4 }}>
      <Icon name={icon} size={20} color={active ? colors.primary : colors.outline} />
      <Text variant="body-md" weight={active ? '700' : '500'} className={active ? '' : 'text-on-surface-variant'}>
        {label}
      </Text>
    </View>
  );
}

/** Two honest steps while the set is made: the questions are written, then every answer is solved again. The second shows once the first has had time. */
export function LoadingSteps() {
  const t = useT();
  const [second, setSecond] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setSecond(true), 5000);
    return () => clearTimeout(id);
  }, []);
  return (
    <View className="gap-2.5 self-stretch rounded-2xl bg-surface-container-lowest p-4" style={{ boxShadow: shadowSm }}>
      <Step icon="edit_note" label={t('practice.step1')} active />
      <Step icon="fact_check" label={t('practice.step2')} active={second} />
    </View>
  );
}

/** One answered question in the results: its mark and prompt; tapping opens the right answer and why. */
export function AnswerReview({ index, prompt, right, chosen, correct, explanation, defaultOpen = false }: { index: number; prompt: string; right: boolean; chosen: string | null; correct: string; explanation: string; defaultOpen?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${index + 1}. ${right ? t('practice.correct') : t('practice.wrong')}. ${prompt}`} onPress={() => setOpen((o) => !o)} className="gap-2 p-3.5">
      <View className="flex-row items-center gap-2.5">
        <Icon name={right ? 'check_circle' : 'cancel'} size={22} color={right ? GREEN : colors.error} />
        <Text variant="body-md" weight="700" numberOfLines={open ? undefined : 2} className="flex-1">
          {prompt}
        </Text>
        <Icon name={open ? 'expand_less' : 'expand_more'} size={22} color={colors.outline} />
      </View>
      {open ? (
        <View className="gap-1.5 pl-8">
          {!right ? (
            <Text variant="body-sm" className="text-on-surface-variant">
              {chosen ? t('practice.youChose', { answer: chosen }) : t('practice.skipped')}
            </Text>
          ) : null}
          <Text variant="body-sm" weight="700">
            {t('practice.rightIs', { answer: correct })}
          </Text>
          <Text variant="body-sm" className="text-on-surface-variant" style={{ lineHeight: 20 }}>
            {explanation}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
