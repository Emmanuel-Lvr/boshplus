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
  /** Small sounds for taps, toggles, tabs, sheets and going back. Needs `soundEffects` on. */
  uiSounds: boolean;
  setUiSounds: (on: boolean) => void;
  /** A sound when an alert, a reply or a cheer arrives while the app is open. Needs `soundEffects` on. */
  alertSounds: boolean;
  setAlertSounds: (on: boolean) => void;
  /** How loud the sound effects play, 0 to 1, on top of the phone's own volume. */
  soundVolume: number;
  setSoundVolume: (volume: number) => void;
  /** Phone alerts when someone replies to the student's question or chooses their answer. On unless the student switches it off (see src/push). */
  pushAlerts: boolean;
  setPushAlerts: (on: boolean) => void;
  /** A notification every day at `reminderMinutes` telling the student it is time to study. Off until they switch it on (see src/reminders). */
  reminders: boolean;
  setReminders: (on: boolean) => void;
  /** When the daily reminder arrives, in minutes after midnight on the phone's own clock (18 * 60 is 6 pm). */
  reminderMinutes: number;
  setReminderMinutes: (minutes: number) => void;
  /** One evening notification when a streak is about to end because nothing has been studied today. Off until switched on. */
  streakAlert: boolean;
  setStreakAlert: (on: boolean) => void;
  /** The student chose to be listed in the Weekly League (first name, level and this week's XP, shown to students on the same course). Off until they join. */
  leagueJoined: boolean;
  setLeagueJoined: (on: boolean) => void;
  /** `guided`: hints and questions first. `direct`: the full answer straight away. */
  tutorMode: TutorMode;
  setTutorMode: (mode: TutorMode) => void;
  /** The student tried the new Exam Centre on the Papers tab while it is in beta (see src/exam-centre/flag.ts). Off until they switch it on. */
  examCentreBeta: boolean;
  setExamCentreBeta: (on: boolean) => void;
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
      uiSounds: true,
      setUiSounds: (uiSounds) => set({ uiSounds }),
      alertSounds: true,
      setAlertSounds: (alertSounds) => set({ alertSounds }),
      soundVolume: 1,
      setSoundVolume: (soundVolume) => set({ soundVolume: Number.isFinite(soundVolume) ? Math.min(1, Math.max(0, soundVolume)) : 1 }),
      pushAlerts: true,
      setPushAlerts: (pushAlerts) => set({ pushAlerts }),
      reminders: false,
      setReminders: (reminders) => set({ reminders }),
      reminderMinutes: 18 * 60,
      setReminderMinutes: (reminderMinutes) => set({ reminderMinutes }),
      streakAlert: false,
      setStreakAlert: (streakAlert) => set({ streakAlert }),
      leagueJoined: false,
      setLeagueJoined: (leagueJoined) => set({ leagueJoined }),
      tutorMode: 'guided',
      setTutorMode: (tutorMode) => set({ tutorMode }),
      examCentreBeta: false,
      setExamCentreBeta: (examCentreBeta) => set({ examCentreBeta }),
      setLanguage: (language) => set({ language }),
      setAiConsent: (aiConsent) => set({ aiConsent }),
      setAnalytics: (analytics) => set({ analytics }),
    }),
    { name: 'boshplus-settings', storage: createJSONStorage(() => appStorage) },
  ),
);
