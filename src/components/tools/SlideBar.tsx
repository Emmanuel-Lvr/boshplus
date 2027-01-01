import { useEffect, useRef, useState } from 'react';
import { PanResponder, View } from 'react-native';

import { kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';

const KNOB = 30;

/** A violet slider, 0 to 1. A screen reader moves it a step at a time. */
export function SlideBar({ value, onChange, label, text, step = 0.05, onActive }: { value: number; onChange: (v: number) => void; label: string; /** What the value means, for a screen reader. */ text: string; step?: number; onActive?: (on: boolean) => void }) {
  const [w, setW] = useState(0);
  const at = Math.max(0, Math.min(1, value));
  const live = useRef({ w, onChange, onActive });
  const start = useRef(0);
  useEffect(() => {
    live.current = { w, onChange, onActive };
  });
  // The refs are only read inside the touch handlers, never while rendering.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() => {
    const go = (x: number) => live.current.w > KNOB && live.current.onChange(Math.max(0, Math.min(1, (x - KNOB / 2) / (live.current.w - KNOB))));
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        live.current.onActive?.(true);
        start.current = e.nativeEvent.locationX;
        go(start.current);
      },
      onPanResponderMove: (_e, g) => go(start.current + g.dx),
      onPanResponderRelease: () => live.current.onActive?.(false),
      onPanResponderTerminate: () => live.current.onActive?.(false),
    });
  });
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onChange(Math.max(0, Math.min(1, at + (e.nativeEvent.actionName === 'increment' ? step : -step))))}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={{ height: 44, justifyContent: 'center' }}
      {...pan.panHandlers}
    >
      <View pointerEvents="none" style={{ height: 10, borderRadius: 5, backgroundColor: soft().track, overflow: 'hidden' }}>
        <View style={{ height: 10, width: `${at * 100}%`, backgroundColor: '#7c4dff' }} />
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: at * Math.max(0, w - KNOB) - 4, top: 3, width: KNOB + 8, height: KNOB + 8, borderRadius: 19, backgroundColor: kp().card, boxShadow: `0 3px 0 0 ${soft().lip}`, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: '#7c4dff' }} />
      </View>
    </View>
  );
}
