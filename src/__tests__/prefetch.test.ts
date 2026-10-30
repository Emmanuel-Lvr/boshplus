import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { prefetchSpeech, speak } from '@/lib/speech';
import { useSettingsStore } from '@/store/settings';

// The phone's file cache, the network and the audio player are replaced so the flow can be followed without a device.
const mockFiles = new Map<string, number>();
const mockPost = jest.fn<(path: string, body: { text: string }) => Promise<unknown>>();

jest.mock('expo-file-system', () => {
  // Clips are kept in a folder of their own and found by listing it (see src/lib/speech.ts), so the fake has folders too.
  const join = (parts: (string | { uri: string })[]) => parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
  const folders = new Set<string>();
  class Directory {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(parts);
    }
    get exists() {
      return folders.has(this.uri);
    }
    create() {
      folders.add(this.uri);
    }
    list() {
      return [...mockFiles.keys()].filter((uri) => uri.slice(0, uri.lastIndexOf('/')) === this.uri).map((uri) => new File(uri));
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
      return mockFiles.has(this.uri);
    }
    get size() {
      return mockFiles.get(this.uri) ?? 0;
    }
    create() {
      mockFiles.set(this.uri, 0);
    }
    write(bytes: Uint8Array) {
      mockFiles.set(this.uri, bytes.length);
    }
    delete() {
      mockFiles.delete(this.uri);
    }
  }
  return { Directory, File, Paths: { cache: new Directory('file:///cache') } };
});

jest.mock('expo-audio', () => ({
  setAudioModeAsync: async () => {},
  // A player that finishes as soon as it is played.
  createAudioPlayer: () => {
    let listener: ((status: { didJustFinish: boolean }) => void) | undefined;
    return {
      addListener: (_event: string, fn: typeof listener) => {
        listener = fn;
        return { remove: () => {} };
      },
      play: () => listener?.({ didJustFinish: true }),
      remove: () => {},
    };
  },
}));

jest.mock('expo-speech', () => ({ getAvailableVoicesAsync: async () => [], speak: () => {}, stop: async () => {} }));
jest.mock('@/lib/api', () => ({ postJson: (path: string, body: { text: string }) => mockPost(path, body) }));

const audioResponse = (status = 200) => ({
  status,
  ok: status === 200,
  json: async () => (status === 200 ? { audio: btoa('x'.repeat(2000)) } : { error: 'rate_limited' }),
});

describe('prefetchSpeech', () => {
  beforeEach(() => {
    mockFiles.clear();
    mockPost.mockReset();
    mockPost.mockImplementation(async () => audioResponse());
    useSettingsStore.setState({ language: 'en', naturalVoice: true, usedListen: true, aiConsent: true });
  });

  it('does nothing for a student who has not used Listen, or who turned the natural voice off', async () => {
    useSettingsStore.setState({ usedListen: false });
    await prefetchSpeech('Differentiation finds the slope of a curve.');
    useSettingsStore.setState({ usedListen: true, naturalVoice: false });
    await prefetchSpeech('Differentiation finds the slope of a curve.');
    expect(mockPost).not.toHaveBeenCalled();
  });

  it('makes only the opening piece, and a later Listen finds it already made', async () => {
    const answer = 'The derivative is the slope of a curve. Think of the speedometer in a car, which shows your speed at one instant. ' +
      'To find it, take the limit of the slope between two points as they come together. Then simplify the result.';
    await prefetchSpeech(answer);
    expect(mockPost).toHaveBeenCalledTimes(1);
    const opening = mockPost.mock.calls[0][1].text;
    expect(opening.length).toBeLessThanOrEqual(110);
    expect(answer.startsWith(opening)).toBe(true);

    // Listening later asks for the rest of the answer, but not for the opening again.
    const states: string[] = [];
    await speak(answer, 'en', true, (s) => states.push(s));
    const asked = mockPost.mock.calls.map(([, body]) => body.text);
    expect(asked.filter((t) => t === opening)).toHaveLength(1);
    expect(asked.length).toBeGreaterThan(1);
    expect(states.at(-1)).toBe('idle');
  });

  it('lets a Listen tap share a piece that is still being made', async () => {
    let finish!: (value: unknown) => void;
    mockPost.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    const answer = 'Great work, that is correct.';
    const prefetch = prefetchSpeech(answer);
    const listening = speak(answer, 'en', true, () => {});
    await Promise.resolve();
    finish(audioResponse());
    await Promise.all([prefetch, listening]);
    expect(mockPost).toHaveBeenCalledTimes(1);
  });

  it('stops making answers ahead of time once the voice service refuses', async () => {
    mockPost.mockImplementation(async () => audioResponse(429));
    await prefetchSpeech('This answer meets the daily limit.');
    expect(mockPost).toHaveBeenCalledTimes(1);

    mockPost.mockClear();
    await prefetchSpeech('The next answer should not even ask.');
    expect(mockPost).not.toHaveBeenCalled();
  });
});
