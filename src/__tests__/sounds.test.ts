import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { playSound } from '@/lib/sounds';
import { useSettingsStore } from '@/store/settings';

const mockPlayer = { seekTo: jest.fn(async (_seconds: number) => {}), play: jest.fn() };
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
    useSettingsStore.setState({ soundEffects: true });
  });

  it('plays the sound from the start and stays quiet when the phone is on silent', async () => {
    playSound('correct');
    await flush();
    expect(mockSetMode).toHaveBeenCalledWith({ playsInSilentMode: false });
    expect(mockPlayer.seekTo).toHaveBeenCalledWith(0);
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
