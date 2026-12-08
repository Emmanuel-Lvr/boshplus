import { Image } from 'expo-image';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { SegmentedProgress } from '@/components/ui/SegmentedProgress';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import type { LockedPrompt } from '@/data/learn';
import { useSheetSound } from '@/hooks/use-sound';
import { colors } from '@/theme';

/**
 * What tapping a locked lesson or unit test shows: why it is locked, how far the student is, and one button to the
 * lesson they are up to. Replaces a plain system alert, so it looks like the rest of the app.
 */
export function LockedSheet({
  prompt,
  about,
  progress,
  onGo,
  onClose,
}: {
  /** Null hides the sheet. */
  prompt: LockedPrompt | null;
  /** The locked step's name, shown small above the title. */
  about?: string;
  /** Lessons done in the unit the student is working through. */
  progress?: { done: number; total: number } | null;
  onGo: (lessonId: string) => void;
  onClose: () => void;
}) {
  useSheetSound(prompt !== null, 'content.locked');
  const insets = useSafeAreaInsets();
  const goTo = prompt?.goTo ?? null;

  return (
    <Modal visible={prompt !== null} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View className="flex-1 justify-end" style={{ backgroundColor: 'rgba(20,20,43,0.5)' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ flex: 1 }} />
        <View
          className="items-center rounded-t-[24px] bg-surface-container-lowest px-gutter pt-3"
          style={{ paddingBottom: Math.max(insets.bottom, 16) + 8, boxShadow: '0 -12px 32px rgba(20,20,43,0.12)' }}
        >
          <View className="mb-4 h-1 w-9 rounded-full bg-outline-variant" />
          {/* Ollie holding a padlock, in place of the flat lock icon. Decorative: the title says it is locked. */}
          <Image source={images.locked} contentFit="contain" style={{ width: 80, height: 119 }} accessible={false} accessibilityIgnoresInvertColors />

          <View className="mt-3 items-center gap-1.5">
            {about ? (
              <Text variant="label-sm" numberOfLines={1} className="uppercase text-on-surface-variant">
                {about}
              </Text>
            ) : null}
            <Text variant="headline-md" accessibilityRole="header" className="text-center">
              {prompt?.title}
            </Text>
            <Text variant="body-md" className="text-center text-on-surface-variant" style={{ maxWidth: 320 }}>
              {prompt?.message}
            </Text>
          </View>

          {progress && progress.total > 0 ? (
            <View className="mt-4 w-full gap-2 rounded-xl bg-surface-container-low p-3">
              <View className="flex-row items-center justify-between">
                <Text variant="label-sm" className="uppercase text-on-surface-variant">
                  Your progress
                </Text>
                <Text variant="label-md" weight="800">
                  {`${progress.done} of ${progress.total} done`}
                </Text>
              </View>
              <SegmentedProgress total={progress.total} filled={progress.done} height={8} filledColor={colors['primary-container']} emptyColor={colors['surface-container-highest']} />
              {goTo?.next ? (
                <Text variant="body-sm" className="text-on-surface-variant">
                  {goTo.next}
                </Text>
              ) : null}
            </View>
          ) : null}

          <View className="mt-4 w-full gap-1">
            {goTo ? <TactileButton label={goTo.label} radius={16} labelWeight="900" trailingIcon="arrow_forward" onPress={() => onGo(goTo.lessonId)} /> : null}
            <Pressable accessibilityRole="button" onPress={onClose} className="h-12 items-center justify-center">
              <Text variant="label-lg" weight="800" className={goTo ? 'text-primary' : 'text-on-surface'}>
                {goTo ? 'Not now' : 'OK'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
