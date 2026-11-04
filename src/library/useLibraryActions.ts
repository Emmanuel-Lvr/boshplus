import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Alert } from 'react-native';

import type { AcademicPath } from '@/academic/types';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { usePremium } from '@/premium/store';

import type { LibraryPaper } from './api';
import { libraryManager, useLibraryLive, useLocalLibrary } from './runtime';
import { rowState, type RowState } from './state';

/**
 * What a past-paper PDF's button does, wherever the paper is listed (the PDF library, the Exam Centre's catalogue and a paper's
 * own page): its state on this phone (download, downloading, read, update...) and the action for that state, all through the one
 * download manager.
 */
export function useLibraryActions(path: AcademicPath) {
  const router = useRouter();
  const t = useT();
  const premium = usePremium();
  const progress = useLibraryLive((s) => s.progress);
  const local = useLocalLibrary(path);

  const localById = useMemo(() => new Map(local.papers.map((l) => [l.paper.id, l])), [local.papers]);
  const queueById = useMemo(() => new Map(local.queue.map((i) => [i.paper.id, i])), [local.queue]);
  const stateOf = (p: LibraryPaper): RowState => rowState(p, localById.get(p.id), queueById.get(p.id), progress[p.id], premium);

  const withManager = (fn: (m: Awaited<ReturnType<typeof libraryManager>>) => Promise<unknown>) =>
    libraryManager()
      .then(fn)
      .catch(() => Alert.alert(t('library.downloads'), t('library.downloadsBroken')));

  const openReader = (p: LibraryPaper) => router.push({ pathname: '/paper-reader', params: { id: p.id } });

  /** The paper's button. `newer` is the version a check found on the server, for an update. */
  const act = (p: LibraryPaper, state: RowState, newer?: number | null) => {
    switch (state.kind) {
      case 'download':
      case 'update':
        haptic.tap();
        void withManager((m) => m.enqueue(state.kind === 'update' && newer ? { ...p, version: newer } : p, path));
        return;
      case 'locked':
      case 'expired':
        router.push('/premium');
        return;
      case 'read':
        openReader(p);
        return;
      case 'downloading':
      case 'waiting':
        void withManager((m) => m.cancel(p.id));
        return;
      case 'failed':
        if (!state.retryable && p.access === 'premium' && !premium) router.push('/premium');
        else void withManager((m) => m.retry(p, path));
    }
  };

  /** A long press on a downloaded paper offers to delete it from the phone. */
  const askDelete = (p: LibraryPaper) => {
    if (!localById.has(p.id)) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert(p.title, t('library.deleteBody'), [
      { text: t('papers.cancel'), style: 'cancel' },
      { text: t('library.delete'), style: 'destructive', onPress: () => void withManager((m) => m.remove(p.id)) },
    ]);
  };

  return { local, localById, stateOf, act, openReader, askDelete, premium };
}
