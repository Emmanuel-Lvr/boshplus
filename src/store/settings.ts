import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { appStorage } from './storage';

export type Language = 'en' | 'fr';
export type TutorMode = 'guided' | 'direct';

/** French if the phone is set to French, English otherwise. The student can change it in Profile. */
function deviceLanguage(): Language {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase().startsWith('fr') ? 'fr' : 'en';
  } catch {
    return 'en';
  }
}

interface SettingsState {
  language: Language;
  /** The student agreed that questions, photos and voice notes go to our server and Google's Gemini. Asked before the first AI use. */
  aiConsent: boolean;
  /** Anonymous usage statistics (screens opened, features used; never questions or photos). Off until the student turns it on. */
  analytics: boolean;
  /** Read answers aloud with the natural AI voice (needs internet and uses more data) instead of the phone's own voice. */
  naturalVoice: boolean;
  setNaturalVoice: (on: boolean) => void;
  /** The tip about downloading a better voice for the phone has been shown once; it is not shown again. */
  voiceTipSeen: boolean;
  setVoiceTipSeen: (seen: boolean) => void;
  /** The student has used Listen with the natural voice, so the start of each new answer is made ahead of time (see prefetchSpeech). */
  usedListen: boolean;
  setUsedListen: (used: boolean) => void;
  /** Back up saved chats with the account, so they follow the student to a new phone. Off until the student turns it on: chats can hold personal details. */
  syncChats: boolean;
  setSyncChats: (on: boolean) => void;
  /** Professor Ollie may pop up with a tip (a streak at risk, mistakes to fix, the next lesson). */
  ollieTips: boolean;
  setOllieTips: (on: boolean) => void;
  /** Short sound effects for answers and finished lessons (see src/lib/sounds.ts). */
  soundEffects: boolean;
  setSoundEffects: (on: boolean) => void;
  /** `guided`: hints and questions first. `direct`: the full answer straight away. */
  tutorMode: TutorMode;
  setTutorMode: (mode: TutorMode) => void;
  setLanguage: (language: Language) => void;
  setAiConsent: (aiConsent: boolean) => void;
  setAnalytics: (analytics: boolean) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      language: deviceLanguage(),
      aiConsent: false,
      analytics: false,
      naturalVoice: true,
      setNaturalVoice: (naturalVoice) => set({ naturalVoice }),
      voiceTipSeen: false,
      setVoiceTipSeen: (voiceTipSeen) => set({ voiceTipSeen }),
      usedListen: false,
      setUsedListen: (usedListen) => set({ usedListen }),
      syncChats: false,
      setSyncChats: (syncChats) => set({ syncChats }),
      ollieTips: true,
      setOllieTips: (ollieTips) => set({ ollieTips }),
      soundEffects: true,
      setSoundEffects: (soundEffects) => set({ soundEffects }),
      tutorMode: 'guided',
      setTutorMode: (tutorMode) => set({ tutorMode }),
      setLanguage: (language) => set({ language }),
      setAiConsent: (aiConsent) => set({ aiConsent }),
      setAnalytics: (analytics) => set({ analytics }),
    }),
    { name: 'boshplus-settings', storage: createJSONStorage(() => appStorage) },
  ),
);
