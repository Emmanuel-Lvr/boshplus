import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { counts } from '@/exams/rules';
import { useT } from '@/i18n';
import { colors } from '@/theme';

/**
 * All the questions at a glance (answered, not answered, flagged, current): tap one to go to it. With `handIn` it is also
 * where the student hands the exam in, after seeing what is left.
 */
export function QuestionGrid({
  visible,
  answers,
  flags,
  current,
  secondsLeft,
  onGo,
  onClose,
  onHandIn,
}: {
  visible: boolean;
  answers: readonly (number | null)[];
  flags: readonly boolean[];
  current: number;
  /** Exam mode's time left, for the hand-in note. */
  secondsLeft: number | null;
  onGo: (idx: number) => void;
  onClose: () => void;
  onHandIn: () => void;
}) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const c = counts(answers, flags);
  const minutes = secondsLeft === null ? null : Math.max(1, Math.ceil(secondsLeft / 60));
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('exams.close')} onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(25,25,48,0.45)' }} />
      <View accessibilityViewIsModal className="gap-space-md rounded-t-[28px] bg-surface px-margin pt-space-md" style={{ paddingBottom: insets.bottom + 16 }}>
        <View className="flex-row items-center">
          <Text variant="headline-sm" className="flex-1" accessibilityRole="header">
            {t('exams.allQuestions')}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('exams.close')} onPress={onClose} className="h-12 w-12 items-center justify-center rounded-full bg-surface-container">
            <Icon name="close" size={22} color={colors['on-surface']} />
          </Pressable>
        </View>

        <View className="flex-row flex-wrap gap-3">
          <Legend swatch={<View className="h-3.5 w-3.5 rounded bg-primary-container" />} label={t('exams.legendAnswered')} />
          <Legend swatch={<View className="h-3.5 w-3.5 rounded border-2 border-outline-variant bg-surface-container-lowest" />} label={t('exams.legendOpen')} />
          <Legend swatch={<Icon name="flag" size={16} color="#D66C00" />} label={t('exams.legendFlagged')} />
        </View>

        <View className="flex-row flex-wrap" style={{ gap: 6 }}>
          {answers.map((a, i) => {
            const open = a === null;
            const flagged = !!flags[i];
            const here = i === current;
            const label = [t('exams.questionN', { n: i + 1 }), open ? t('exams.legendOpen') : t('exams.legendAnswered'), flagged ? t('exams.legendFlagged') : null, here ? t('exams.current') : null].filter(Boolean).join(', ');
            return (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityLabel={label}
                onPress={() => onGo(i)}
                className="h-10 items-center justify-center rounded-[10px]"
                style={{
                  width: '11.4%',
                  backgroundColor: open ? colors['surface-container-lowest'] : colors['primary-container'],
                  borderWidth: open ? 2 : 0,
                  borderColor: colors['outline-variant'],
                  boxShadow: flagged ? 'inset 0 0 0 3px #D66C00' : undefined,
                  outlineWidth: here ? 3 : 0,
                  outlineColor: colors['on-surface'],
                  outlineStyle: 'solid',
                  outlineOffset: 2,
                }}
              >
                <Text variant="label-md" weight="900" style={{ color: open ? colors['on-surface'] : '#ffffff' }}>
                  {i + 1}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View className="gap-2 rounded-2xl bg-surface-container-lowest p-space-md" style={{ borderWidth: 1, borderColor: colors['outline-variant'] }}>
          <Text variant="body-lg" weight="900">
            {t('exams.readyTitle')}
          </Text>
          <View className="flex-row gap-2">
            <Count n={c.answered} label={t('exams.countAnswered')} bg={colors['primary-fixed']} />
            <Count n={c.unanswered} label={t('exams.countOpen')} bg={colors['surface-container']} />
            <Count n={c.flagged} label={t('exams.countFlagged')} bg="#FFE7D1" />
          </View>
          <Text variant="body-sm" className="text-on-surface-variant">
            {[minutes !== null ? t('exams.timeLeftNote', { n: minutes }) : null, c.unanswered ? t('exams.blankNote') : null, t('exams.savedNote')].filter(Boolean).join(' ')}
          </Text>
        </View>

        <View className="flex-row gap-2">
          <View className="flex-1">
            <TactileButton label={t('exams.keepGoing')} tone="soft" onPress={onClose} />
          </View>
          <View className="flex-1">
            <TactileButton label={t('exams.handIn')} onPress={onHandIn} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Legend({ swatch, label }: { swatch: React.ReactNode; label: string }) {
  return (
    <View className="flex-row items-center gap-1.5">
      {swatch}
      <Text variant="body-sm" weight="800" className="text-on-surface-variant">
        {label}
      </Text>
    </View>
  );
}

function Count({ n, label, bg }: { n: number; label: string; bg: string }) {
  return (
    <View className="min-w-0 flex-1 items-center rounded-xl px-1 py-2" style={{ backgroundColor: bg }}>
      <Text variant="headline-sm">{n}</Text>
      <Text variant="body-sm" numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}
