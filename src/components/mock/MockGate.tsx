import { useRouter } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { images } from '@/assets';
import { useReauth } from '@/components/community/parts';
import { softPage, SoftState } from '@/components/exam-centre/ExamParts';
import { Btn } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { useT } from '@/i18n';
import type { MockOutcome } from '@/mock/sync';

/** The Exam Centre, whatever was opened before. */
export function useToCentre() {
  const router = useRouter();
  return () => {
    if (router.canDismiss()) router.dismissAll();
    router.navigate({ pathname: '/(tabs)/past-questions', params: { section: 'home' } });
  };
}

/** A mock-day page with nothing to show yet: still asking, or plainly why not. */
export function MockEmpty({ outcome, onRetry, title, body }: { outcome: MockOutcome | null; onRetry: () => void; title?: string; body?: string }) {
  const t = useT();
  const router = useRouter();
  const signIn = useReauth();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/past-questions'));
  return (
    <Screen tabBar={false} bottomPad={24} {...softPage()}>
      <TitleRow title={t('mock.title')} onBack={back} label={t('community.back')} />
      <View style={{ paddingHorizontal: 16 }}>
        {!outcome ? (
          <View style={{ height: 300, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator size="large" color={soft().ink} accessibilityLabel={t('mock.title')} />
          </View>
        ) : outcome === 'signed-out' ? (
          <SoftState image={images.wave} title={t('invite.logIn')}>
            <Btn tone="violet" label={t('invite.logIn')} onPress={signIn} />
          </SoftState>
        ) : outcome === 'offline' || outcome === 'failed' ? (
          <SoftState image={images.offline} title={t('invite.offline')} body={t('mock.failed')}>
            <Btn tone="violet" label={t('invite.again')} onPress={onRetry} />
          </SoftState>
        ) : (
          <SoftState image={images.sleepy} title={title ?? t('mock.noDay')} body={body ?? t('mock.noDayBody')}>
            <Btn tone="violet" label={t('community.back')} onPress={back} />
          </SoftState>
        )}
      </View>
    </Screen>
  );
}
