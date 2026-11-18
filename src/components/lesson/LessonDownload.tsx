import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Btn, Hdr, K, T, kp } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { useT } from '@/i18n';
import { LessonsError } from '@/lessons/api';
import { ensureLesson } from '@/lessons/downloads';

/**
 * Shown instead of a lesson whose text is not on the phone yet (approved after the app was built and not saved). It
 * fetches the lesson at once; once it arrives the lesson screen shows it and it stays saved for offline. With no
 * connection, Ollie explains that one connection is needed, with a way to try again or go back to the saved lessons.
 */
export function LessonDownload({ id, title, crumb }: { id: string; title: string; crumb: string }) {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const [state, setState] = useState<'loading' | 'offline' | 'gone'>('loading');

  // The state starts at 'loading'; only "Try again" sets it back.
  const fetchIt = useCallback(() => {
    ensureLesson(id).catch((error: unknown) => setState(error instanceof LessonsError && error.code === 'not_found' ? 'gone' : 'offline'));
  }, [id]);
  const load = () => {
    setState('loading');
    fetchIt();
  };

  useEffect(() => {
    fetchIt();
  }, [fetchIt]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/learn'));

  return (
    <Screen tabBar={false}>
      <Hdr inset={false} onBack={back} backLabel={t('ls.back')} right={<T k="tag" color={p.primary} numberOfLines={1} style={{ flex: 1 }}>{crumb}</T>} />
      {state === 'loading' ? (
        <View style={{ alignItems: 'center', justifyContent: 'center', gap: 12, paddingVertical: 120 }} accessibilityLiveRegion="polite">
          <ActivityIndicator color={K.blue} />
          <T k="sm" color={p.sub}>
            {t('dl.loading')}
          </T>
        </View>
      ) : (
        <View style={{ alignItems: 'center', gap: 14, paddingHorizontal: 28, paddingTop: 48, paddingBottom: 32 }}>
          <Image source={images.offline} contentFit="contain" style={{ width: 180, height: 220 }} accessible={false} accessibilityIgnoresInvertColors />
          <T k="h1" center accessibilityRole="header">
            {state === 'gone' ? t('dl.gone') : t('dl.offTitle')}
          </T>
          {state === 'offline' ? (
            <T k="b" center color={p.sub}>
              {t('dl.offBody', { title })}
            </T>
          ) : null}
          {state === 'offline' ? <Btn icon="refresh" label={t('dl.retry')} onPress={load} style={{ alignSelf: 'stretch', marginTop: 8 }} /> : null}
          <Pressable accessibilityRole="button" onPress={() => router.replace('/(tabs)/learn')} style={{ minHeight: 44, justifyContent: 'center' }}>
            <T k="lbl" color={p.primary}>
              {t('dl.studySaved')}
            </T>
          </Pressable>
        </View>
      )}
    </Screen>
  );
}
