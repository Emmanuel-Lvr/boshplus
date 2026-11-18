import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create } from 'react-test-renderer';

import { useSheetSound } from '@/hooks/use-sound';
import { audioSessionChanged, playEvent, playSound } from '@/lib/sounds';
import { __test, groupEnabled, preload, shouldPlay, volumeFor } from '@/sound/engine';
import { SOUND_EVENTS } from '@/sound/events';
import { CUES, CUE_NAMES, PRELOAD } from '@/sound/registry';
import { useSettingsStore } from '@/store/settings';

const mockPlayers: { source: unknown; seekTo: jest.Mock; play: jest.Mock; pause: jest.Mock; remove: jest.Mock; volume: number }[] = [];
const mockCreate = jest.fn((source: unknown) => {
  const player = { source, seekTo: jest.fn(async () => {}), play: jest.fn(), pause: jest.fn(), remove: jest.fn(), volume: 1 };
  mockPlayers.push(player);
  return player;
});
const mockSetMode = jest.fn(async (_mode: object) => {});

jest.mock('expo-audio', () => ({
  createAudioPlayer: (source: unknown) => mockCreate(source),
  setAudioModeAsync: (mode: object) => mockSetMode(mode),
}));

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
let clock = 0;
const advance = (ms: number) => {
  clock += ms;
};
const played = () => mockPlayers.reduce((n, p) => n + p.play.mock.calls.length, 0);

beforeEach(() => {
  __test.reset();
  clock = 1_000_000;
  __test.setClock(() => clock);
  mockPlayers.length = 0;
  mockCreate.mockClear();
  mockSetMode.mockClear();
  useSettingsStore.setState({ soundEffects: true, uiSounds: true, alertSounds: true, soundVolume: 1 });
});
afterEach(() => __test.reset());

describe('the settings', () => {
  it('plays nothing at all with Sound effects off', () => {
    useSettingsStore.setState({ soundEffects: false });
    for (const name of CUE_NAMES) expect(shouldPlay(name)).toBe(false);
  });

  it('silences only the interface sounds with Interface sounds off', () => {
    useSettingsStore.setState({ uiSounds: false });
    expect(groupEnabled('ui')).toBe(false);
    expect(shouldPlay('toggleOn')).toBe(false);
    expect(shouldPlay('correct')).toBe(true);
    expect(shouldPlay('notification')).toBe(true);
  });

  it('silences only the alert sounds with Alert sounds off', () => {
    useSettingsStore.setState({ alertSounds: false });
    expect(shouldPlay('notification')).toBe(false);
    expect(shouldPlay('receive')).toBe(false);
    expect(shouldPlay('wrong')).toBe(true);
  });

  it('scales every sound by the volume setting, and plays nothing at zero', () => {
    useSettingsStore.setState({ soundVolume: 0.6 });
    expect(volumeFor('correct')).toBe(0.6);
    expect(volumeFor('tap')).toBe(0.24);
    useSettingsStore.setState({ soundVolume: 0 });
    expect(shouldPlay('correct')).toBe(false);
  });

  it('keeps a bad stored volume inside 0 to 1', () => {
    useSettingsStore.getState().setSoundVolume(7);
    expect(useSettingsStore.getState().soundVolume).toBe(1);
    useSettingsStore.getState().setSoundVolume(Number.NaN);
    expect(useSettingsStore.getState().soundVolume).toBe(1);
  });

  it('sets the player to the scaled volume when it plays', async () => {
    useSettingsStore.setState({ soundVolume: 0.5 });
    playSound('correct');
    await flush();
    expect(mockPlayers[0].volume).toBe(0.5);
    expect(mockPlayers[0].play).toHaveBeenCalledTimes(1);
  });
});

describe('no pile-ups', () => {
  it('does not repeat a cue inside its cooldown, and does after it', () => {
    expect(shouldPlay('toggleOn')).toBe(true);
    advance(30);
    expect(shouldPlay('toggleOn')).toBe(false);
    advance(CUES.toggleOn.cooldownMs);
    expect(shouldPlay('toggleOn')).toBe(true);
  });

  it('starts at most three sounds at once', () => {
    expect(['tap', 'pick', 'toggleOn', 'toggleOff'].map((n) => shouldPlay(n as never))).toEqual([true, true, true, false]);
    advance(300);
    expect(shouldPlay('toggleOff')).toBe(true);
  });

  it('keeps interface sounds quiet for a moment after an important one, so it is heard clearly', () => {
    expect(shouldPlay('correct')).toBe(true);
    advance(100);
    expect(shouldPlay('tap')).toBe(false);
    expect(shouldPlay('levelUp')).toBe(true); // a more important sound still plays
    advance(800);
    expect(shouldPlay('tap')).toBe(true);
  });

  it('lets a preview the student asked for play straight away', () => {
    expect(shouldPlay('tap')).toBe(true);
    expect(shouldPlay('tap', true)).toBe(true);
  });
});

describe('the app in the background', () => {
  it('starts nothing while the app is not in front', () => {
    __test.setActive(false);
    expect(shouldPlay('correct')).toBe(false);
    __test.setActive(true);
    expect(shouldPlay('correct')).toBe(true);
  });
});

describe('the audio session', () => {
  it('sets "quiet on silent" once, not before every sound', async () => {
    playSound('correct');
    await flush();
    advance(1000);
    playSound('wrong');
    await flush();
    expect(mockSetMode).toHaveBeenCalledTimes(1);
    expect(mockSetMode).toHaveBeenCalledWith({ playsInSilentMode: false });
    expect(played()).toBe(2);
  });

  it('sets it again after speech or the microphone changed it', async () => {
    playSound('correct');
    await flush();
    audioSessionChanged();
    advance(1000);
    playSound('wrong');
    await flush();
    expect(mockSetMode).toHaveBeenCalledTimes(2);
  });

  it('leaves the session alone for the microphone blip, then sets it up before the next sound', async () => {
    playSound('micOn', { keepSession: true });
    await flush();
    expect(mockSetMode).not.toHaveBeenCalled();
    playSound('correct');
    await flush();
    expect(mockSetMode).toHaveBeenCalledTimes(1);
  });

  it('reuses one player per sound', async () => {
    playSound('correct');
    await flush();
    advance(1000);
    playSound('correct');
    await flush();
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(mockPlayers[0].seekTo).toHaveBeenCalledWith(0);
  });

  it('never throws when the audio system fails', async () => {
    mockSetMode.mockRejectedValueOnce(new Error('no audio output'));
    expect(() => playSound('levelUp')).not.toThrow();
    await flush();
    expect(played()).toBe(0);
  });
});

describe('preloading', () => {
  it('makes the players for the common sounds ahead of time', () => {
    preload(PRELOAD);
    expect(mockCreate).toHaveBeenCalledTimes(PRELOAD.length);
  });

  it('makes none for sounds that could not play anyway', () => {
    useSettingsStore.setState({ uiSounds: false });
    preload(['tap', 'correct']);
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });
});

describe('the event table', () => {
  it('maps every app event to a sound that exists', () => {
    for (const cue of Object.values(SOUND_EVENTS)) expect(CUES[cue]).toBeDefined();
  });

  it('plays the event’s sound', async () => {
    playEvent('badge.earned');
    await flush();
    expect(mockCreate).toHaveBeenCalledWith(CUES.badge.source);
  });
});

describe('a sheet’s sound', () => {
  function Sheet({ visible }: { visible: boolean }) {
    useSheetSound(visible);
    return null;
  }

  it('plays nothing on its first render, "open" when it shows and "close" when it goes', async () => {
    let root: ReturnType<typeof create> | undefined;
    await act(async () => {
      root = create(<Sheet visible={false} />);
    });
    expect(mockCreate).not.toHaveBeenCalled();
    await act(async () => root!.update(<Sheet visible />));
    expect(mockCreate).toHaveBeenLastCalledWith(CUES.open.source);
    await act(async () => root!.update(<Sheet visible />));
    expect(mockCreate).toHaveBeenCalledTimes(1);
    advance(1000);
    await act(async () => root!.update(<Sheet visible={false} />));
    expect(mockCreate).toHaveBeenLastCalledWith(CUES.close.source);
  });
});

describe('the sound files', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require('node:fs') as typeof import('node:fs');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const path = require('node:path') as typeof import('node:path');
  const root = path.join(__dirname, '..', '..');
  const registry = fs.readFileSync(path.join(root, 'src', 'sound', 'registry.ts'), 'utf8');
  const files = [...registry.matchAll(/require\('\.\.\/\.\.\/(assets\/sounds\/[^']+)'\)/g)].map((m) => m[1]);

  it('has a file on disk for every sound in the list', () => {
    expect(files.length).toBe(CUE_NAMES.length);
    for (const file of files) expect(fs.existsSync(path.join(root, file))).toBe(true);
  });

  it('keeps the UI SFX files small, as real MP3s, under their original names', () => {
    const original = new Set(['press', 'select', 'deselect', 'toggle-on', 'toggle-off', 'open', 'close', 'back', 'copy', 'send', 'success', 'check', 'error', 'warning', 'blocked', 'delete', 'notification', 'receive', 'badge', 'achievement', 'reward', 'bonus', 'start', 'stop', 'checkpoint']);
    const soft = files.filter((f) => f.startsWith('assets/sounds/soft/'));
    expect(soft.length).toBe(original.size);
    for (const file of soft) {
      expect(original.has(path.basename(file, '.mp3'))).toBe(true);
      const bytes = fs.readFileSync(path.join(root, file));
      expect(bytes.length).toBeLessThan(16 * 1024);
      const id3 = bytes.toString('ascii', 0, 3) === 'ID3';
      const frame = bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
      expect(id3 || frame).toBe(true);
    }
  });

  it('ships the CC0 licence with the UI SFX files', () => {
    const licence = fs.readFileSync(path.join(root, 'assets', 'sounds', 'soft', 'LICENSE-AUDIO.txt'), 'utf8');
    expect(licence).toContain('CC0 1.0');
  });
});
