import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { isComboRun, resultSound } from '@/data/quiz-progress';
import { playSound } from '@/lib/sounds';
import { __test } from '@/sound/engine';
import { useSettingsStore } from '@/store/settings';

const mockPlayer = { seekTo: jest.fn(async (_seconds: number) => {}), play: jest.fn(), pause: jest.fn(), remove: jest.fn(), volume: 1 };
const mockCreate = jest.fn((..._args: unknown[]) => mockPlayer);
const mockSetMode = jest.fn(async (_mode: object) => {});

jest.mock('expo-audio', () => ({
  createAudioPlayer: (...args: unknown[]) => mockCreate(...args),
  setAudioModeAsync: (mode: object) => mockSetMode(mode),
}));

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('playSound', () => {
  beforeEach(() => {
    mockPlayer.seekTo.mockClear();
    mockPlayer.play.mockClear();
    mockSetMode.mockClear();
    __test.reset();
    useSettingsStore.setState({ soundEffects: true });
  });

  it('plays the sound from the start and stays quiet when the phone is on silent', async () => {
    playSound('correct');
    await flush();
    expect(mockSetMode).toHaveBeenCalledWith({ playsInSilentMode: false });
    expect(mockPlayer.seekTo).toHaveBeenCalledWith(0);
    expect(mockPlayer.play).toHaveBeenCalledTimes(1);
  });

  it('leaves the audio session alone when asked to, so the microphone can start', async () => {
    playSound('micOn', { keepSession: true });
    await flush();
    expect(mockSetMode).not.toHaveBeenCalled();
    expect(mockPlayer.play).toHaveBeenCalledTimes(1);
  });

  it('does nothing when sound effects are turned off', async () => {
    useSettingsStore.setState({ soundEffects: false });
    playSound('wrong');
    await flush();
    expect(mockSetMode).not.toHaveBeenCalled();
    expect(mockPlayer.play).not.toHaveBeenCalled();
  });

  it('never throws when the audio system fails', async () => {
    mockSetMode.mockRejectedValueOnce(new Error('no audio output'));
    expect(() => playSound('levelUp')).not.toThrow();
    await flush();
    expect(mockPlayer.play).not.toHaveBeenCalled();
  });
});

describe('which sound a finished quiz or paper plays', () => {
  it('cheers a perfect score, chimes for a pass and stays kind under half marks', () => {
    expect(resultSound(10, 10)).toBe('perfect');
    expect(resultSound(7, 10)).toBe('complete');
    expect(resultSound(5, 10)).toBe('complete');
    expect(resultSound(4, 10)).toBe('tryAgain');
    expect(resultSound(0, 10)).toBe('tryAgain');
  });

  it('plays the plain chime when there were no questions (a lesson on its own)', () => {
    expect(resultSound(0, 0)).toBe('complete');
  });
});

describe('a run of right answers', () => {
  it('earns the combo sound at 3 and 5 in a row, then every 5 more', () => {
    expect([1, 2, 3, 4, 5, 6, 9, 10, 15].filter(isComboRun)).toEqual([3, 5, 10, 15]);
  });
});

describe('the sound files', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require('node:fs') as typeof import('node:fs');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const path = require('node:path') as typeof import('node:path');
  const dir = path.join(__dirname, '..', '..', 'assets', 'sounds');
  const info = (name: string) => {
    const b = fs.readFileSync(path.join(dir, `${name}.wav`));
    return { riff: b.toString('ascii', 0, 4), channels: b.readUInt16LE(22), rate: b.readUInt32LE(24), bits: b.readUInt16LE(34), seconds: (b.length - 44) / (b.readUInt32LE(24) * 2) };
  };

  it('has a valid mono 16-bit WAV for every sound the app can play', () => {
    for (const name of ['select', 'correct', 'wrong', 'complete', 'levelUp', 'reply', 'micOn', 'micOff', 'streak', 'combo', 'perfect', 'tryAgain']) {
      expect(info(name)).toMatchObject({ riff: 'RIFF', channels: 1, rate: 44100, bits: 16 });
    }
  });

  it('keeps the microphone blips short, so they are over before the recording begins', () => {
    expect(info('micOn').seconds).toBeLessThan(0.4);
    expect(info('micOff').seconds).toBeLessThan(0.4);
  });
});
