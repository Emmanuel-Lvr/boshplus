import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { File } from 'expo-file-system';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Linking } from 'react-native';

import { track } from '@/lib/analytics';
import { ensureAiConsent } from '@/lib/consent';
import { haptic } from '@/lib/haptics';
import { audioSessionChanged, playSound } from '@/lib/sounds';
import { transcribeVoiceNote } from '@/lib/transcribe';
import { TutorError } from '@/lib/tutor';

/** A voice note is cut off here, so a forgotten recording cannot run on (and stays small enough to upload). */
const MAX_SECONDS = 60;

export type VoiceState = 'idle' | 'recording' | 'transcribing';

/**
 * Speech does not need CD quality: the transcriber listens at 16 kHz mono, so recording that way makes the upload
 * about a quarter of the size (4 KB a second instead of 16), which is most of the wait on a mobile connection.
 * Metering lets the screen draw the microphone level while the student speaks.
 */
const VOICE_NOTE = { ...RecordingPresets.HIGH_QUALITY, sampleRate: 16_000, numberOfChannels: 1, bitRate: 32_000, isMeteringEnabled: true };

/**
 * Tap-to-talk dictation: `toggle()` starts recording, and a second call stops it, sends it for transcription
 * and hands the text to `onText`. `cancel()` throws a recording away, or stops waiting for a transcript that is on its
 * way (its text is then dropped). Asks for the microphone the first time, and says so kindly if it is refused.
 */
export function useVoiceInput(onText: (text: string) => void) {
  const recorder = useAudioRecorder(VOICE_NOTE);
  const [state, setState] = useState<VoiceState>('idle');
  const stateRef = useRef<VoiceState>('idle');
  const limitTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Counts recordings sent for transcription; cancelling bumps it so a late answer for an earlier one is ignored.
  const runRef = useRef(0);
  // The recorder being stopped after a cancel: a new recording waits for it.
  const stopping = useRef<Promise<void>>(Promise.resolve());
  const onTextRef = useRef(onText);
  useEffect(() => {
    onTextRef.current = onText;
  });

  const update = (next: VoiceState) => {
    stateRef.current = next;
    setState(next);
  };

  const finish = useCallback(async () => {
    clearTimeout(limitTimer.current);
    if (stateRef.current !== 'recording') return;
    const run = ++runRef.current;
    update('transcribing');
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      audioSessionChanged();
      // Only once the session is back to playback: a blip played while it is switching can be cut off or break the switch.
      playSound('micOff');
      const uri = recorder.uri;
      if (!uri) throw new TutorError('server', 'I could not save that recording. Please try again.');
      const text = await transcribeVoiceNote(uri);
      if (run !== runRef.current) return; // Cancelled while it was being written down.
      if (text) onTextRef.current(text);
      else Alert.alert("I didn’t catch that", 'Tap the microphone and try again, a little closer this time.');
    } catch (e) {
      if (run === runRef.current) Alert.alert('Voice question', e instanceof TutorError ? e.message : 'Something went wrong. Please try again.');
    } finally {
      if (run === runRef.current) update('idle');
    }
  }, [recorder]);

  const cancel = useCallback(() => {
    clearTimeout(limitTimer.current);
    const was = stateRef.current;
    if (was === 'idle') return;
    runRef.current += 1;
    update('idle');
    track('voice_cancelled', { while: was });
    if (was === 'recording') {
      // The recording is thrown away without being sent anywhere.
      stopping.current = (async () => {
        try {
          await recorder.stop();
        } catch {
          // Already stopped.
        }
        try {
          await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
          audioSessionChanged();
        } catch {
          // Carry on with the current session.
        }
        playSound('micOff');
        try {
          if (recorder.uri) new File(recorder.uri).delete();
        } catch {
          // Already gone: nothing to clean up.
        }
      })();
    }
  }, [recorder]);

  const start = useCallback(async () => {
    if (!(await ensureAiConsent())) return;
    const permission = await AudioModule.requestRecordingPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Microphone is off',
        'Allow microphone access so you can ask Professor Ollie by voice.',
        permission.canAskAgain ? [{ text: 'OK' }] : [{ text: 'Not now', style: 'cancel' }, { text: 'Open Settings', onPress: () => void Linking.openSettings() }],
      );
      return;
    }
    try {
      await stopping.current;
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      audioSessionChanged();
      // The start blip plays while the recorder gets ready, so it is over before anything is recorded. It must not touch
      // the audio session (see playSound), which is already set up for recording.
      playSound('micOn', { keepSession: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      haptic.select();
      track('voice_started');
      update('recording');
      limitTimer.current = setTimeout(() => void finish(), MAX_SECONDS * 1000);
    } catch {
      Alert.alert('Voice question', 'I could not start the microphone. Please try again.');
    }
  }, [recorder, finish]);

  const toggle = useCallback(() => {
    if (stateRef.current === 'idle') void start();
    else if (stateRef.current === 'recording') void finish();
  }, [start, finish]);

  // Leaving the screen mid-recording drops the recording.
  useEffect(
    () => () => {
      clearTimeout(limitTimer.current);
      if (stateRef.current === 'recording') void recorder.stop().catch(() => {});
    },
    [recorder],
  );

  /** The current input level from 0 (silence) to 1 (loud), or undefined when the device gives no metering. Cheap to call often. */
  const getLevel = useCallback((): number | undefined => {
    try {
      const db = recorder.getStatus().metering;
      // Quiet rooms sit near -55 dB and clear speech near -30 to -10: a curve keeps quiet bars low and speech lively.
      return typeof db === 'number' ? Math.pow(Math.min(1, Math.max(0, (db + 60) / 50)), 1.5) : undefined;
    } catch {
      return undefined;
    }
  }, [recorder]);

  return { state, toggle, cancel, getLevel };
}
