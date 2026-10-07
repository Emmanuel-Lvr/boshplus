import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import * as Speech from 'expo-speech';
import { AppState } from 'react-native';

import { useSettingsStore, type Language } from '@/store/settings';
import { postJson } from './api';
import { piecesForSpeech, plainForSpeech, speechKey } from './speech-text';
import { chooseVoice, voiceTier, type SystemVoice, type VoiceTier } from './voices';

export type SpeakState = 'loading' | 'playing' | 'idle';

/** The voice installed on the phone that is (or would be) used, and how natural it sounds. */
export interface PhoneVoice {
  /** Undefined when the phone offered no voice for the language and its own default is used. */
  name?: string;
  tier: VoiceTier;
}

/** Changes whenever speech is stopped or restarted, so work started for an earlier request can tell it is out of date. */
let session = 0;
let player: AudioPlayer | null = null;
let releasePlayback: (() => void) | null = null;

/** The first piece must come quickly or the phone's own voice takes over; later pieces are made while the first plays. */
const FIRST_PIECE_TIMEOUT_MS = 9_000;
const LATER_PIECE_TIMEOUT_MS = 30_000;
/**
 * When the natural voice fails, it is not tried again for a while: on the free tier the daily allowance runs out after a
 * few answers, and asking again would only make the student wait before the phone's own voice starts.
 */
let naturalBlockedUntil = 0;
/** A block is only ever made longer: a quota refusal (30 minutes) must not be shortened by the general failure that follows it. */
const block = (ms: number) => {
  naturalBlockedUntil = Math.max(naturalBlockedUntil, Date.now() + ms);
};

/** How many pieces are being made ahead of the one that is playing. */
const AHEAD = 2;

/* ------------------------------------------------------------------ the phone's own voice */

let voiceCache: Partial<Record<Language, SystemVoice | undefined>> = {};

// A student who has just downloaded a better voice in Settings should hear it when they come back, not after a restart.
AppState.addEventListener('change', (state) => {
  if (state === 'active') voiceCache = {};
});

async function systemVoiceFor(language: Language): Promise<SystemVoice | undefined> {
  if (language in voiceCache) return voiceCache[language];
  try {
    const voices = (await Speech.getAvailableVoicesAsync()) as SystemVoice[];
    voiceCache[language] = chooseVoice(voices, language);
  } catch {
    voiceCache[language] = undefined;
  }
  return voiceCache[language];
}

/** The best voice installed on the phone for a language, for showing which one is in use. */
export async function phoneVoice(language: Language): Promise<PhoneVoice> {
  voiceCache = {};
  const voice = await systemVoiceFor(language);
  return voice ? { name: voice.name, tier: voiceTier(voice) } : { tier: 'basic' };
}

/** Reads the text with the best voice installed on the phone. Works offline. */
async function speakWithSystemVoice(
  text: string,
  language: Language,
  id: number,
  onState: (s: SpeakState) => void,
  onPhoneVoice?: (voice: PhoneVoice) => void,
): Promise<void> {
  const voice = await systemVoiceFor(language);
  if (id !== session) return;
  onPhoneVoice?.(voice ? { name: voice.name, tier: voiceTier(voice) } : { tier: 'basic' });
  onState('playing');
  const end = () => {
    if (id === session) onState('idle');
  };
  Speech.speak(text, { language: language === 'fr' ? 'fr-FR' : 'en-GB', voice: voice?.identifier, rate: 0.93, pitch: 1.02, onDone: end, onStopped: end, onError: end });
}

/* ------------------------------------------------------------------ the natural (neural) voice */

const cached = (key: string, i: number) => new File(Paths.cache, `voice-${key}-${i}.wav`);

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/** Pieces being made right now, so a Listen tap that arrives while the same piece is being made ahead of time waits for it instead of asking again. */
const making = new Map<string, Promise<string>>();

/** Makes one piece of speech (or finds it already made) and returns the audio file. Rejects when the server cannot. */
function makePiece(piece: string, key: string, i: number): Promise<string> {
  const file = cached(key, i);
  if (file.exists && file.size > 1000) return Promise.resolve(file.uri);
  const id = `${key}-${i}`;
  const running = making.get(id);
  if (running) return running;
  const job = requestPiece(piece, key, i).finally(() => making.delete(id));
  making.set(id, job);
  return job;
}

async function requestPiece(piece: string, key: string, i: number): Promise<string> {
  const timeout = i === 0 ? FIRST_PIECE_TIMEOUT_MS : LATER_PIECE_TIMEOUT_MS;
  const file = cached(key, i);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const response = await Promise.race([
    postJson('/api/speak', { text: piece }),
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), timeout);
    }),
  ]).finally(() => clearTimeout(timer));
  const data = (await response.json()) as { audio?: string };
  if (response.status === 429) block(30 * 60_000);
  if (!response.ok || !data.audio) throw new Error('no audio');
  if (file.exists) file.delete();
  file.create();
  file.write(base64ToBytes(data.audio));
  return file.uri;
}

/**
 * Makes the opening piece of a new answer while the student is still reading it, so Listen can start at once. It costs
 * one voice request per answer, so it only runs for students who already use Listen with the natural voice, and never
 * while the natural voice is blocked (for example after its daily allowance ran out).
 */
export async function prefetchSpeech(rawText: string): Promise<void> {
  const { language, naturalVoice, usedListen, aiConsent } = useSettingsStore.getState();
  if (!naturalVoice || !usedListen || !aiConsent || Date.now() < naturalBlockedUntil) return;
  const first = piecesForSpeech(plainForSpeech(rawText))[0];
  if (!first) return;
  try {
    await makePiece(first, `${language}-${speechKey(first)}`, 0);
  } catch {
    block(2 * 60_000);
  }
}

function playFile(uri: string, id: number): Promise<void> {
  return new Promise((resolve) => {
    if (id !== session) return resolve();
    const p = createAudioPlayer({ uri });
    player = p;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      sub.remove();
      try {
        p.remove();
      } catch {
        // Already released.
      }
      if (player === p) player = null;
      releasePlayback = null;
      resolve();
    };
    const sub = p.addListener('playbackStatusUpdate', (status) => {
      if (status.didJustFinish) finish();
    });
    releasePlayback = finish;
    p.play();
  });
}

/**
 * Plays the answer piece by piece. Returns false when not even the first piece could be made (the caller then falls
 * back to the phone's voice); once it has started, a later failure just ends the reading.
 */
async function speakNaturally(
  text: string,
  language: Language,
  id: number,
  onState: (s: SpeakState) => void,
  onPhoneVoice?: (voice: PhoneVoice) => void,
): Promise<boolean> {
  if (Date.now() < naturalBlockedUntil) return false;
  // The first piece is kept short so the voice starts sooner; the rest are made while it plays.
  const pieces = piecesForSpeech(text);
  if (!pieces.length) return false;
  const keys = pieces.map((p) => `${language}-${speechKey(p)}`);
  const jobs = new Map<number, Promise<string>>();
  const start = (i: number) => {
    if (i < pieces.length && !jobs.has(i)) {
      const job = makePiece(pieces[i], keys[i], i);
      job.catch(() => {}); // Handled when it is awaited.
      jobs.set(i, job);
    }
  };
  // Only the first piece at first: asking for several at once slows the voice service down.
  start(0);

  for (let i = 0; i < pieces.length; i++) {
    if (id !== session) return true;
    onState('loading');
    let uri: string;
    try {
      uri = await jobs.get(i)!;
    } catch {
      block(2 * 60_000);
      if (i === 0) return false;
      // A later piece could not be made: carry on from here with the phone's own voice.
      await speakWithSystemVoice(pieces.slice(i).join(' '), language, id, onState, onPhoneVoice);
      return true;
    }
    if (id !== session) return true;
    for (let k = 1; k <= AHEAD; k++) start(i + k);
    onState('playing');
    await playFile(uri, id);
  }
  if (id === session) onState('idle');
  return true;
}

/* ------------------------------------------------------------------ public */

export function stopSpeaking(): void {
  session += 1;
  releasePlayback?.();
  void Speech.stop();
}

/**
 * Reads an answer aloud. With `natural` it uses the AI voice (needs internet; pieces are kept on the phone so a replay
 * is instant) and falls back to the best voice installed on the phone when that is not available. `onPhoneVoice` is
 * told which of the phone's voices is used whenever the phone's voice, not the AI voice, does the reading.
 */
export async function speak(
  rawText: string,
  language: Language,
  natural: boolean,
  onState: (s: SpeakState) => void,
  onPhoneVoice?: (voice: PhoneVoice) => void,
): Promise<void> {
  stopSpeaking();
  const id = session;
  const text = plainForSpeech(rawText);
  if (!text) return onState('idle');
  onState('loading');
  try {
    // A playback session that stays audible with the silent switch on, and is not left in recording mode.
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
  } catch {
    // Carry on with the current session.
  }
  if (id !== session) return;
  if (natural && (await speakNaturally(text, language, id, onState, onPhoneVoice))) return;
  if (id !== session) return;
  await speakWithSystemVoice(text, language, id, onState, onPhoneVoice);
}
