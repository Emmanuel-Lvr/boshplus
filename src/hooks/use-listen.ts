import { useCallback, useEffect, useState } from 'react';

import { track } from '@/lib/analytics';
import { speak, stopSpeaking, type SpeakState } from '@/lib/speech';
import { useSettingsStore } from '@/store/settings';

/**
 * Reads text aloud with the voice the student chose in Settings (the natural voice, or the phone's own when that is not
 * available), and stops by itself when the screen is left. `toggle` starts reading, or stops it when it is already reading.
 */
export function useListen(source: string) {
  const language = useSettingsStore((s) => s.language);
  const natural = useSettingsStore((s) => s.naturalVoice);
  const [state, setState] = useState<SpeakState>('idle');

  useEffect(() => () => stopSpeaking(), []);

  const stop = useCallback(() => {
    stopSpeaking();
    setState('idle');
  }, []);

  const toggle = useCallback(
    (text: string) => {
      if (state !== 'idle') return stop();
      track('listen', { source, natural });
      if (natural) useSettingsStore.getState().setUsedListen(true);
      void speak(text, language, natural, setState);
    },
    [state, stop, source, natural, language],
  );

  return { state, toggle, stop };
}
