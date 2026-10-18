import { useCallback, useEffect, useRef, useState } from 'react';

import { nextChunk, nextLesson, previousLesson, type Position, type QueueItem } from '@/lib/audio-queue';
import { track } from '@/lib/analytics';
import { speak, stopSpeaking, type SpeakState } from '@/lib/speech';
import { useSettingsStore } from '@/store/settings';

/**
 * Plays a queue of lessons aloud, piece after piece, lesson after lesson, with the voice chosen in Settings.
 * `play` starts (or restarts) at a position, `pause` stops where it is, and a sleep timer stops it by itself.
 */
export function useAudioQueue(queue: readonly QueueItem[]) {
  const language = useSettingsStore((s) => s.language);
  const natural = useSettingsStore((s) => s.naturalVoice);
  const [pos, setPos] = useState<Position>({ item: 0, chunk: 0 });
  const [state, setState] = useState<SpeakState>('idle');
  const [playing, setPlaying] = useState(false);
  const [sleepAt, setSleepAt] = useState<number | null>(null);
  // Changes whenever playback is started or stopped, so a piece that finishes late cannot start the next one.
  const run = useRef(0);
  const queueRef = useRef(queue);
  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  const stop = useCallback(() => {
    run.current += 1;
    stopSpeaking();
    setPlaying(false);
    setState('idle');
  }, []);

  const playFrom = useCallback(
    async (start: Position) => {
      const q = queueRef.current;
      if (!q[start.item]) return;
      stopSpeaking();
      run.current += 1;
      const mine = run.current;
      setPlaying(true);
      let at: Position | null = start;
      track('listen', { source: 'audio-queue', natural });
      while (at && mine === run.current) {
        setPos(at);
        let finished = false;
        await speak(q[at.item].chunks[at.chunk], language, natural, (s) => {
          if (mine !== run.current) return;
          setState(s);
          if (s === 'idle') finished = true;
        });
        // `speak` resolves once the reading is set going; wait until the state says it ended.
        while (mine === run.current && !finished) await new Promise((r) => setTimeout(r, 250));
        if (mine !== run.current) return;
        at = nextChunk(q, at);
      }
      if (mine === run.current) {
        setPlaying(false);
        setState('idle');
      }
    },
    [language, natural],
  );

  const toggle = useCallback(() => (playing ? stop() : void playFrom(pos)), [playing, stop, playFrom, pos]);
  const skipNext = useCallback(() => {
    const n = nextLesson(queueRef.current, pos);
    if (!n) return stop();
    setPos(n);
    if (playing) void playFrom(n);
  }, [pos, playing, playFrom, stop]);
  const skipBack = useCallback(() => {
    const p = previousLesson(pos);
    setPos(p);
    if (playing) void playFrom(p);
  }, [pos, playing, playFrom]);
  const jumpTo = useCallback(
    (item: number) => {
      const p = { item, chunk: 0 };
      setPos(p);
      void playFrom(p);
    },
    [playFrom],
  );

  // The sleep timer stops the reading when its time comes.
  useEffect(() => {
    if (!sleepAt) return;
    const id = setTimeout(() => {
      stop();
      setSleepAt(null);
    }, Math.max(0, sleepAt - Date.now()));
    return () => clearTimeout(id);
  }, [sleepAt, stop]);

  // Leaving the screen silences it.
  useEffect(
    () => () => {
      run.current += 1;
      stopSpeaking();
    },
    [],
  );

  const setSleepMinutes = useCallback((m: number) => setSleepAt(m > 0 ? Date.now() + m * 60_000 : null), []);

  return { pos, state, playing, sleepAt, toggle, skipNext, skipBack, jumpTo, setSleepMinutes };
}
