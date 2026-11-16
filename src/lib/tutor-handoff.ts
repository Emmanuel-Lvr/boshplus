import { router } from 'expo-router';

import { useScanStore } from '@/store/scan';

/**
 * Opens the AI tutor with a question already written for the student: the tutor screen sends it on arrival. From a lesson,
 * pass its id: the new chat keeps it, and Ollie reads that lesson's notes before answering.
 */
export function openTutorWith(text: string, lessonId?: string): void {
  useScanStore.getState().setPending(text, lessonId ?? null);
  router.push('/tutor');
}
