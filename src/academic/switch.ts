import { getPastPapers } from '@/data/past-questions';
import { deletePdf } from '@/lib/pdf';
import { keepLibraryPath } from '@/library/runtime';
import { useAcademicStore, normaliseProfile } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { usePapersStore } from '@/store/papers';
import { useTutorStore } from '@/store/tutor';
import { useUserStore } from '@/store/user';

import type { AcademicProfile } from './types';

/**
 * Makes `next` the student's one academic profile. When the path changes, everything that belonged to
 * the old path and could still be on screen is cleared in the same step, so no old-path content can
 * linger. Screens need no refresh call: they read the profile from the store, and the tab navigator
 * is keyed on the store's epoch, which this bumps.
 *
 * Kept: XP, level and streak (they belong to the student, not a path), best past-paper scores,
 * finished lessons and the mistake bank. Those are stored by content id and every read goes through
 * the path-scoped data layer, so they stay invisible until the student returns to that path.
 */
export function changeAcademicPath(next: AcademicProfile): AcademicProfile {
  const store = useAcademicStore.getState();
  const previous = store.profile;
  const profile = normaliseProfile(next);
  store.commit(profile);

  if (previous && previous.path !== profile.path) {
    // Unfinished attempts, bookmarks and downloaded PDFs of the old path.
    const keep = new Set(getPastPapers(profile.path).map((p) => p.id));
    const { removedDownloads } = usePapersStore.getState().dropOutside(keep);
    removedDownloads.forEach(deletePdf);
    // Downloaded past-paper PDFs of the old path, and any still waiting to download.
    keepLibraryPath(profile.path);
    // One-shot hand-offs between screens.
    useMistakesStore.getState().setLastReview(null);
    useUserStore.getState().clearReward();
    // Tutor conversations belong to a path too: the old path's chat is forgotten.
    useTutorStore.getState().keepOnly(profile.path);
  }
  return profile;
}
