import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, View } from 'react-native';

import { images } from '@/assets';
import { Col, Hdr, T, kp } from '@/components/kit';
import { AskPanel, type InitialAction } from '@/components/smartscan/AskPanel';
import { ScanState } from '@/components/smartscan/ScanParts';
import { questionTitle, smartScanApi, SmartScanError, type ScanPaper, type ScanQuestion } from '@/smartscan/api';
import { useAcademicProfile } from '@/store/academic';

const ACTIONS: InitialAction[] = ['explain', 'solve', 'hint', 'breakdown', 'similar', 'related', 'practise'];

/** Ask AI on one question, opened from its details screen with the action the student tapped already running. */
export default function SmartScanAskScreen() {
  const router = useRouter();
  const p = kp();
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
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: p.bg }}>
      <Hdr
        onBack={() => (router.canGoBack() ? router.back() : router.navigate('/paper-library'))}
        backLabel="Back"
        right={
          <Col f1 style={{ paddingLeft: 4 }}>
            <T k="tag" color={p.violetInk}>
              ASK AI
            </T>
            <T k="h3" numberOfLines={1} accessibilityRole="header">
              {data ? `${questionTitle(data.question)} · ${data.paper.title}` : 'Professor Ollie'}
            </T>
          </Col>
        }
      />
      {!Number.isInteger(id) ? (
        <ScanState image={images.oops} title="This question could not be opened" body="It is not available any more." />
      ) : data === undefined ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={p.primary} />
        </View>
      ) : data === null ? (
        <ScanState image={images.oops} title="This question could not be opened" body={problem ?? 'It is not available any more.'} />
      ) : (
        <AskPanel path={path} question={data.question} paper={data.paper} initial={initial} />
      )}
    </KeyboardAvoidingView>
  );
}
