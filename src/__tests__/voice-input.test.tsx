import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { useVoiceInput } from '@/hooks/use-voice-input';

// The microphone, the file system and the transcriber are replaced so the recording flow can be followed without a device.
const mockRecorder = {
  uri: 'file:///cache/recording.m4a',
  prepareToRecordAsync: jest.fn(async () => {}),
  record: jest.fn(),
  stop: jest.fn(async () => {}),
  getStatus: () => ({ metering: -30 }),
};
const mockDelete = jest.fn();
const mockTranscribe = jest.fn<(uri: string) => Promise<string>>();

jest.mock('expo-audio', () => ({
  AudioModule: { requestRecordingPermissionsAsync: async () => ({ granted: true, canAskAgain: true }) },
  RecordingPresets: { HIGH_QUALITY: { extension: '.m4a' } },
  setAudioModeAsync: async () => {},
  useAudioRecorder: () => mockRecorder,
}));
jest.mock('expo-file-system', () => ({
  File: class {
    uri: string;
    constructor(uri: string) {
      this.uri = uri;
    }
    delete() {
      mockDelete(this.uri);
    }
  },
}));
jest.mock('@/lib/transcribe', () => ({ transcribeVoiceNote: (uri: string) => mockTranscribe(uri) }));
jest.mock('@/lib/consent', () => ({ ensureAiConsent: async () => true }));
jest.mock('@/lib/haptics', () => ({ haptic: { select: () => {}, tap: () => {} } }));
jest.mock('@/lib/analytics', () => ({ track: () => {} }));
const mockSound = jest.fn<(name: string) => void>();
jest.mock('@/lib/sounds', () => ({ playSound: (name: string) => mockSound(name), playEvent: jest.fn(), audioSessionChanged: jest.fn(), warmSounds: jest.fn() }));

type Voice = ReturnType<typeof useVoiceInput>;

const mounted: ReactTestRenderer[] = [];

/** Mounts the hook and returns a way to read its latest value. */
function mount(onText: (text: string) => void) {
  const current: { voice?: Voice } = {};
  function Harness() {
    current.voice = useVoiceInput(onText);
    return null;
  }
  act(() => {
    mounted.push(create(<Harness />));
  });
  return () => current.voice!;
}

/** Runs a button press, then lets the recording work that follows it finish (toggle() does not return its promise). */
async function press(action: () => void) {
  await act(async () => action());
  await act(async () => {});
  await act(async () => {});
}

describe('useVoiceInput', () => {
  const onText = jest.fn<(text: string) => void>();
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

  afterEach(() => {
    // Unmounting stops a recording that a test left running, and with it the one-minute limit timer.
    mounted.splice(0).forEach((renderer) => act(() => renderer.unmount()));
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockRecorder.uri = 'file:///cache/recording.m4a';
  });

  it('turns a finished recording into text', async () => {
    mockTranscribe.mockResolvedValue('How do I factorise x squared minus nine?');
    const voice = mount(onText);
    await press(() => voice().toggle());
    expect(voice().state).toBe('recording');
    await press(() => voice().toggle());
    expect(onText).toHaveBeenCalledWith('How do I factorise x squared minus nine?');
    expect(voice().state).toBe('idle');
  });

  it('throws a recording away when it is cancelled: nothing is transcribed and the file is deleted', async () => {
    const voice = mount(onText);
    await press(() => voice().toggle());
    await press(() => voice().cancel());
    expect(voice().state).toBe('idle');
    expect(mockRecorder.stop).toHaveBeenCalledTimes(1);
    expect(mockDelete).toHaveBeenCalledWith('file:///cache/recording.m4a');
    expect(mockTranscribe).not.toHaveBeenCalled();
    expect(onText).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
  });

  it('drops the text, without an alert, when the student stops waiting for it', async () => {
    let answer!: (text: string) => void;
    mockTranscribe.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    const voice = mount(onText);
    await press(() => voice().toggle());
    await press(() => voice().toggle());
    expect(voice().state).toBe('transcribing');

    await press(() => voice().cancel());
    expect(voice().state).toBe('idle');

    // The transcript arrives after the student gave up on it.
    await press(() => answer('a late answer'));
    expect(onText).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
    expect(voice().state).toBe('idle');
  });

  it('does not let a cancelled transcript reset a new recording', async () => {
    let answer!: (text: string) => void;
    mockTranscribe.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    const voice = mount(onText);
    await press(() => voice().toggle());
    await press(() => voice().toggle());
    await press(() => voice().cancel());

    // A second question is started while the first transcript is still on its way.
    await press(() => voice().toggle());
    expect(voice().state).toBe('recording');
    await press(() => answer('the first, abandoned answer'));
    expect(voice().state).toBe('recording');
    expect(onText).not.toHaveBeenCalled();
  });

  it('does nothing when cancelled while idle', async () => {
    const voice = mount(onText);
    await press(() => voice().cancel());
    expect(voice().state).toBe('idle');
    expect(mockRecorder.stop).not.toHaveBeenCalled();
    expect(mockSound).not.toHaveBeenCalled();
  });

  it('blips when the microphone starts and when it stops, whether the note is kept or thrown away', async () => {
    mockTranscribe.mockResolvedValue('A question.');
    const kept = mount(onText);
    await press(() => kept().toggle());
    expect(mockSound.mock.calls.map(([n]) => n)).toEqual(['micOn']);
    await press(() => kept().toggle());
    expect(mockSound.mock.calls.map(([n]) => n)).toEqual(['micOn', 'micOff']);

    mockSound.mockClear();
    const dropped = mount(onText);
    await press(() => dropped().toggle());
    await press(() => dropped().cancel());
    expect(mockSound.mock.calls.map(([n]) => n)).toEqual(['micOn', 'micOff']);
  });
});
