import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { AskPanel, type InitialAction } from '@/components/smartscan/AskPanel';
import { ScanState } from '@/components/smartscan/ScanParts';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { questionTitle, smartScanApi, SmartScanError, type ScanPaper, type ScanQuestion } from '@/smartscan/api';
import { useAcademicProfile } from '@/store/academic';
import { colors } from '@/theme';

const ACTIONS: InitialAction[] = ['explain', 'solve', 'hint', 'breakdown', 'similar', 'related', 'practise'];

/** Ask AI on one question, opened from its details screen with the action the student tapped already running. */
export default function SmartScanAskScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string; action?: string }>();
  const id = Number.parseInt(params.id ?? '', 10);
  const initial = ACTIONS.find((a) => a === params.action) ?? null;
  const path = useAcademicProfile().path;
  const [data, setData] = useState<{ question: ScanQuestion; paper: ScanPaper } | null | undefined>(undefined);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!Number.isInteger(id)) return;
    let live = true;
    smartScanApi
      .question(path, id)
      .then((r) => live && setData(r))
      .catch((error) => {
        if (!live) return;
        setData(null);
        setProblem(error instanceof SmartScanError ? error.message : 'Something went wrong. Please try again.');
      });
    return () => {
      live = false;
    };
  }, [id, path]);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1 bg-surface" style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <View className="flex-row items-center gap-2 px-4 pb-2 pt-1">
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.navigate('/paper-library'))} className="h-12 w-12 items-center justify-center rounded-2xl bg-surface-container">
          <Icon name="arrow_back_ios_new" size={22} color={colors['on-surface']} />
        </Pressable>
        <View className="min-w-0 flex-1">
          <Text variant="label-md" weight="900" className="tracking-widest" style={{ color: colors.tertiary }}>
            ASK AI
          </Text>
          <Text variant="headline-sm" className="text-on-surface" numberOfLines={1} accessibilityRole="header">
            {data ? `${questionTitle(data.question)} · ${data.paper.title}` : 'Professor Ollie'}
          </Text>
        </View>
      </View>
      {!Number.isInteger(id) ? (
        <ScanState image={images.oops} title="This question could not be opened" body="It is not available any more." />
      ) : data === undefined ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : data === null ? (
        <ScanState image={images.oops} title="This question could not be opened" body={problem ?? 'It is not available any more.'} />
      ) : (
        <AskPanel path={path} question={data.question} paper={data.paper} initial={initial} />
      )}
    </KeyboardAvoidingView>
  );
}
