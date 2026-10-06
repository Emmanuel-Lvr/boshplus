import { router } from 'expo-router';

import { useScanStore } from '@/store/scan';

/** Opens the AI tutor with a question already written for the student: the tutor screen sends it on arrival. */
export function openTutorWith(text: string): void {
  useScanStore.getState().setPending(text);
  router.push('/tutor');
}
