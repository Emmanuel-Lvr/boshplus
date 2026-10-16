import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { piecesForSpeech, plainForSpeech, speechKey } from '@/lib/speech-text';

const MAIN = 'gemini-3.8-flash-tts';
const LITE = 'gemini-3.8-flash-lite-tts';
const SENTENCES = Array.from({ length: 8 }, (_, n) => `Sentence number ${n} explains one small idea about angles in a clear and friendly way for you.`);
const TEXT = SENTENCES.join(' ');
const PIECES = piecesForSpeech(plainForSpeech(TEXT));
const KEYS = PIECES.map((p) => `en-${speechKey(p)}`);

type Body = { text: string; model?: string };
type Answer = { status: number; ok: boolean; json: () => Promise<unknown> };

/** A clip the server made: more than the 1,000 bytes the phone needs to believe it. */
const made = (model: string, voice = 'Sulafat'): Answer => ({ status: 200, ok: true, json: async () => ({ audio: 'A'.repeat(2800), model, voice }) });
const failed = (status: number): Answer => ({ status, ok: false, json: async () => ({ error: 'x' }) });

let handler: (body: Body) => Answer;
let requests: Body[];
let played: string[];
let spoken: string[];
let disk: Map<string, number>;

/** What the phone's own voice has been told to say, and what the natural voice has been asked and has played. */
async function load(): Promise<typeof import('@/lib/speech')> {
  jest.resetModules();
  disk = new Map();
  const dirs = new Set<string>();
  requests = [];
  played = [];
  spoken = [];

  jest.doMock('expo-file-system', () => {
    const join = (parts: (string | { uri: string })[]) => parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    class Directory {
      uri: string;
      constructor(...parts: (string | { uri: string })[]) {
        this.uri = join(parts);
      }
      get exists() {
        return dirs.has(this.uri);
      }
      create() {
        dirs.add(this.uri);
      }
      get name() {
        return this.uri.split('/').pop() as string;
      }
      list() {
        return [...disk.keys()].filter((u) => u.slice(0, u.lastIndexOf('/')) === this.uri).map((u) => new File(u));
      }
    }
    class File {
      uri: string;
      constructor(...parts: (string | { uri: string })[]) {
        this.uri = join(parts);
      }
      get name() {
        return this.uri.split('/').pop() as string;
      }
      get exists() {
        return disk.has(this.uri);
      }
      get size() {
        return disk.get(this.uri) ?? 0;
      }
      create() {
        disk.set(this.uri, 0);
      }
      write(bytes: Uint8Array) {
        disk.set(this.uri, bytes.length);
      }
      delete() {
        disk.delete(this.uri);
      }
    }
    return { Directory, File, Paths: { cache: new Directory('file:///cache') } };
  });
  jest.doMock('expo-audio', () => ({
    setAudioModeAsync: async () => undefined,
    createAudioPlayer: ({ uri }: { uri: string }) => {
      let listener: ((s: { didJustFinish: boolean }) => void) | undefined;
      return {
        addListener: (_event: string, cb: (s: { didJustFinish: boolean }) => void) => {
          listener = cb;
          return { remove: () => undefined };
        },
        play: () => {
          played.push(uri);
          setTimeout(() => listener?.({ didJustFinish: true }), 0);
        },
        remove: () => undefined,
      };
    },
  }));
  jest.doMock('expo-speech', () => ({
    getAvailableVoicesAsync: async () => [],
    stop: async () => undefined,
    speak: (text: string, options: { onDone?: () => void }) => {
      spoken.push(text);
      setTimeout(() => options.onDone?.(), 0);
    },
  }));
  jest.doMock('@/lib/api', () => ({
    postJson: async (_path: string, body: Body) => {
      requests.push(body);
      return handler(body);
    },
  }));
  return jest.requireActual('@/lib/speech');
}

beforeEach(() => {
  handler = () => made(MAIN);
});
afterEach(() => {
  jest.resetModules();
});

describe('reading an answer in the natural voice', () => {
  it('makes the answer in several pieces, and asks every later piece for the model that made the first', async () => {
    expect(PIECES.length).toBeGreaterThanOrEqual(4);
    const { speak } = await load();
    await speak(TEXT, 'en', true, () => undefined);

    expect(requests).toHaveLength(PIECES.length);
    expect(requests[0].model).toBeUndefined();
    for (const body of requests.slice(1)) expect(body.model).toBe(MAIN);
    expect(played).toHaveLength(PIECES.length);
    expect(spoken).toEqual([]);
  });

  it('follows the backup model when it is the one that made the first piece, so the answer is never split between two models', async () => {
    handler = (body) => made(body.model ?? LITE);
    const { speak } = await load();
    await speak(TEXT, 'en', true, () => undefined);

    expect(requests[0].model).toBeUndefined();
    for (const body of requests.slice(1)) expect(body.model).toBe(LITE);
    expect(spoken).toEqual([]);

    // Heard again, it comes from the phone: every piece was saved under the model that made it.
    const before = requests.length;
    await speak(TEXT, 'en', true, () => undefined);
    expect(requests).toHaveLength(before);
    expect(played).toHaveLength(PIECES.length * 2);
  });

  it('tries a later piece once more with the same model before giving up the natural voice', async () => {
    // The piece fails the first time it is asked for; the retry is the next request for it.
    let failedOnce = false;
    handler = (body) => {
      if (body.text === PIECES[2] && !failedOnce) {
        failedOnce = true;
        return failed(502);
      }
      return made(body.model ?? MAIN);
    };
    const { speak } = await load();
    await speak(TEXT, 'en', true, () => undefined);

    const forThird = requests.filter((r) => r.text === PIECES[2]);
    expect(forThird).toHaveLength(2);
    expect(forThird.every((r) => r.model === MAIN)).toBe(true);
    expect(played).toHaveLength(PIECES.length);
    expect(spoken).toEqual([]);
  });

  it('says so when the phone\'s voice takes over, and reads only what is left', async () => {
    handler = (body) => (body.text === PIECES[2] ? failed(502) : made(body.model ?? MAIN));
    const { speak } = await load();
    await speak(TEXT, 'en', true, () => undefined);

    expect(requests.filter((r) => r.text === PIECES[2])).toHaveLength(2);
    expect(played).toHaveLength(2);
    expect(spoken).toHaveLength(1);
    expect(spoken[0].startsWith("Switching to your phone's voice.")).toBe(true);
    expect(spoken[0]).toContain(PIECES[2]);
    expect(spoken[0]).toContain(PIECES[PIECES.length - 1]);
    expect(spoken[0]).not.toContain(PIECES[0]);
  });

  it('says it in French for a French student', async () => {
    handler = (body) => (body.text === PIECES[2] ? failed(502) : made(body.model ?? MAIN));
    const { speak } = await load();
    await speak(TEXT, 'fr', true, () => undefined);
    expect(spoken[0]?.startsWith('Je passe à la voix de ton téléphone.')).toBe(true);
  });

  it('does not ask again when the model has no allowance left', async () => {
    handler = (body) => (body.text === PIECES[2] ? failed(429) : made(body.model ?? MAIN));
    const { speak } = await load();
    await speak(TEXT, 'en', true, () => undefined);

    expect(requests.filter((r) => r.text === PIECES[2])).toHaveLength(1);
    expect(spoken[0].startsWith("Switching to your phone's voice.")).toBe(true);
  });

  it('refuses a clip from another model, tells the student, and forgets the stale first piece', async () => {
    handler = (body) => (body.text === PIECES[2] ? made(LITE) : made(body.model ?? MAIN));
    const { speak } = await load();
    await speak(TEXT, 'en', true, () => undefined);

    expect(spoken).toHaveLength(1);
    expect(spoken[0].startsWith("Switching to your phone's voice.")).toBe(true);
    expect(played).toHaveLength(2);
    // The saved first piece is gone, so the next reading makes the whole answer afresh.
    expect([...disk.keys()].some((uri) => uri.includes(`${KEYS[0]}-0@`))).toBe(false);
    // A change at the server is not a failing service: nothing is blocked, so the next reading tries the natural voice again.
    handler = (body) => made(body.model ?? MAIN);
    const before = requests.length;
    await speak(TEXT, 'en', true, () => undefined);
    expect(requests.length).toBeGreaterThan(before);
    expect(spoken).toHaveLength(1);
  });

  it('keeps clips apart by who made them: a saved piece from one model is not used by a reading made by another', async () => {
    handler = (body) => made(body.model ?? LITE);
    const { speak } = await load();
    await speak(TEXT, 'en', true, () => undefined);
    const names = [...disk.keys()].map((u) => u.split('/').pop() as string);
    expect(names).toHaveLength(PIECES.length);
    expect(names.every((n) => n.includes(`@${encodeURIComponent(LITE)}@Sulafat.wav`))).toBe(true);
    expect(names.some((n) => n.includes(MAIN))).toBe(false);
  });

  it('with an older server that does not say who made a clip, still reads in one go', async () => {
    handler = () => ({ status: 200, ok: true, json: async () => ({ audio: 'A'.repeat(2800) }) });
    const { speak } = await load();
    await speak(TEXT, 'en', true, () => undefined);
    expect(played).toHaveLength(PIECES.length);
    expect(spoken).toEqual([]);
    // Nothing was pinned, because there was no model to pin.
    expect(requests.every((r) => r.model === undefined)).toBe(true);
  });

  it('uses the phone\'s voice from the start, with no announcement, when not even the first piece can be made', async () => {
    handler = () => failed(502);
    const { speak } = await load();
    await speak(TEXT, 'en', true, () => undefined);
    expect(played).toHaveLength(0);
    expect(spoken).toHaveLength(1);
    expect(spoken[0].startsWith('Switching')).toBe(false);
    expect(spoken[0]).toContain(PIECES[0]);
  });
});
