import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import * as Speech from 'expo-speech';
import { AppState } from 'react-native';

import { audioSessionChanged } from '@/sound/engine';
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
/** The one retry of a later piece is made while the piece before it plays, so it does not need to wait as long. */
const RETRY_TIMEOUT_MS = 15_000;
/** Said by the phone's voice when it takes over part way through an answer, so the change is explained and not just heard. */
const SWITCH_NOTICE: Record<Language, string> = {
  en: "Switching to your phone’s voice.",
  fr: 'Je passe à la voix de ton téléphone.',
};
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

/**
 * Who made a clip. Two models sound different even when asked for the same voice, and so does the same model on another
 * server setting, so every clip of one reading must have the same maker or the voice seems to change half way through.
 */
interface ClipIdentity {
  model: string;
  voice: string;
}

interface Clip extends ClipIdentity {
  uri: string;
}

/**
 * Clips live in a folder of their own, and each file name says who made it: `<text>-<piece>@<model>@<voice>.wav`. A clip
 * made by one model is therefore never found when the reading is being made by another.
 */
const CLIP_FOLDER = 'voice-clips';
const SEPARATOR = '@';
/** What the server calls a maker it did not name (an older server): everything from it counts as one maker. */
const UNNAMED = 'unnamed';

const clipName = (key: string, i: number, who: ClipIdentity) => `${key}-${i}${SEPARATOR}${encodeURIComponent(who.model)}${SEPARATOR}${encodeURIComponent(who.voice)}.wav`;

let folderReady = false;
function clipFolder(): Directory {
  const folder = new Directory(Paths.cache, CLIP_FOLDER);
  if (!folderReady) {
    try {
      if (!folder.exists) {
        folder.create();
        // Clips made before the folder existed carry no maker, so they can never be matched: they are cleared out, once.
        for (const entry of new Directory(Paths.cache).list()) {
          if (entry instanceof File && /^voice-.*\.wav$/.test(entry.name)) entry.delete();
        }
      }
    } catch {
      // The cache is only a speed-up: carry on without it.
    }
    folderReady = true;
  }
  return folder;
}

/** A clip already on the phone. With `who`, only one by that maker; without, any (the first piece starts a reading, so it decides the maker). */
function findClip(key: string, i: number, who?: ClipIdentity): Clip | undefined {
  try {
    const folder = clipFolder();
    if (who) {
      const file = new File(folder, clipName(key, i, who));
      return file.exists && file.size > 1000 ? { ...who, uri: file.uri } : undefined;
    }
    const prefix = `${key}-${i}${SEPARATOR}`;
    const names = folder
      .list()
      .filter((entry): entry is File => entry instanceof File && entry.name.startsWith(prefix) && entry.name.endsWith('.wav') && entry.size > 1000)
      .sort((x, y) => (x.name < y.name ? -1 : 1));
    for (const file of names) {
      const [model, voice] = file.name.slice(prefix.length, -4).split(SEPARATOR).map(decodeURIComponent);
      if (model && voice) return { model, voice, uri: file.uri };
    }
  } catch {
    // Treated as not cached.
  }
  return undefined;
}

/** Forgets the saved first piece of a reading, so the next reading makes it afresh instead of meeting a maker that no longer matches. */
function forgetFirstClip(key: string): void {
  try {
    const prefix = `${key}-0${SEPARATOR}`;
    for (const entry of clipFolder().list()) {
      if (entry instanceof File && entry.name.startsWith(prefix)) entry.delete();
    }
  } catch {
    // Nothing to forget.
  }
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/** Why a clip could not be made, and whether asking again could help. */
class ClipError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
    /** The server answered with a different maker than the reading is using. */
    readonly mismatch = false,
  ) {
    super(message);
  }
}

/** Pieces being made right now, so a Listen tap that arrives while the same piece is being made ahead of time waits for it instead of asking again. */
const making = new Map<string, Promise<Clip>>();

/** Makes one piece of speech (or finds it already made). `who` is the maker the rest of the reading uses; the first piece has none yet. Rejects when the server cannot. */
function makePiece(piece: string, key: string, i: number, who?: ClipIdentity): Promise<Clip> {
  const hit = findClip(key, i, who);
  if (hit) return Promise.resolve(hit);
  const id = `${key}-${i}-${who ? `${who.model}-${who.voice}` : ''}`;
  const running = making.get(id);
  if (running) return running;
  const job = produceClip(piece, key, i, who).finally(() => making.delete(id));
  making.set(id, job);
  return job;
}

async function produceClip(piece: string, key: string, i: number, who?: ClipIdentity): Promise<Clip> {
  try {
    return await requestClip(piece, key, i, who, i === 0 ? FIRST_PIECE_TIMEOUT_MS : LATER_PIECE_TIMEOUT_MS);
  } catch (error) {
    // A later piece gets one more try with the same maker. This runs while the piece before it is still playing, so it costs
    // the student nothing, and it is far better than the voice changing in the middle of the answer.
    if (i > 0 && who && error instanceof ClipError && error.retryable) return requestClip(piece, key, i, who, RETRY_TIMEOUT_MS);
    throw error;
  }
}

async function requestClip(piece: string, key: string, i: number, who: ClipIdentity | undefined, timeout: number): Promise<Clip> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let response: Response;
  try {
    response = await Promise.race([
      // The same limit is passed on, so a request given up on is also closed rather than left downloading audio.
      postJson('/api/speak', { text: piece, ...(who && who.model !== UNNAMED ? { model: who.model } : {}) }, { timeoutMs: timeout }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), timeout);
      }),
    ]);
  } catch {
    // No connection, or it took too long: worth another go.
    throw new ClipError('no answer', true);
  } finally {
    clearTimeout(timer);
  }
  const data = (await response.json().catch(() => ({}))) as { audio?: string; model?: string; voice?: string };
  if (response.status === 429) block(30 * 60_000);
  if (!response.ok || !data.audio) throw new ClipError('no audio', response.status === 502 || response.status === 504);
  const made: ClipIdentity = { model: data.model || UNNAMED, voice: data.voice || UNNAMED };
  if (who && (made.model !== who.model || made.voice !== who.voice)) throw new ClipError('another voice', false, true);
  const file = new File(clipFolder(), clipName(key, i, made));
  if (file.exists) file.delete();
  file.create();
  // Written in full before the clip is handed to the player.
  await file.write(base64ToBytes(data.audio));
  return { ...made, uri: file.uri };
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
  const jobs = new Map<number, Promise<Clip>>();
  // Who made the first piece decides who makes the rest, so the whole answer is in one voice.
  let maker: ClipIdentity | undefined;
  const start = (i: number) => {
    if (i < pieces.length && !jobs.has(i) && (i === 0 || maker)) {
      const job = makePiece(pieces[i], keys[i], i, maker);
      job.catch(() => {}); // Handled when it is awaited.
      jobs.set(i, job);
    }
  };
  // Only the first piece at first: asking for several at once slows the voice service down.
  start(0);

  for (let i = 0; i < pieces.length; i++) {
    if (id !== session) return true;
    onState('loading');
    let clip: Clip;
    try {
      clip = await jobs.get(i)!;
    } catch (error) {
      // Not trying the natural voice again for a short while keeps a failing service from making every answer wait.
      if (!(error instanceof ClipError && error.mismatch)) block(2 * 60_000);
      if (i === 0) return false;
      // The server has changed who makes the voice since this answer's first piece was saved: forget that piece, so the next reading is whole.
      if (error instanceof ClipError && error.mismatch) forgetFirstClip(keys[0]);
      // A later piece could not be made, even after a second try: the rest is read by the phone's own voice, and it says so first.
      await speakWithSystemVoice(`${SWITCH_NOTICE[language]} ${pieces.slice(i).join(' ')}`, language, id, onState, onPhoneVoice);
      return true;
    }
    if (id !== session) return true;
    if (i === 0) maker = { model: clip.model, voice: clip.voice };
    for (let k = 0; k <= AHEAD; k++) start(i + k);
    onState('playing');
    await playFile(clip.uri, id);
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
  // The next sound effect sets the session back to "quiet on silent" first.
  audioSessionChanged();
  if (id !== session) return;
  if (natural && (await speakNaturally(text, language, id, onState, onPhoneVoice))) return;
  if (id !== session) return;
  await speakWithSystemVoice(text, language, id, onState, onPhoneVoice);
}
