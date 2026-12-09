import { useState } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { K, kp, Row, T } from '@/components/kit';
import { haptic } from '@/lib/haptics';

/**
 * A slider for the lesson blocks: drag or tap along the track; a screen reader adjusts it one step at a time. Sideways
 * drags only, so the chat still scrolls when the finger moves up or down.
 */
export function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
  color = K.blue,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  color?: string;
}) {
  const p = kp();
  // Kept on the UI thread with the finger: the track's width, and the last value sent (so each step is sent once).
  const width = useSharedValue(1);
  const last = useSharedValue(value);
  const [dragging, setDragging] = useState(false);
  const shown = format ? format(value) : String(value);
  const snap = (v: number) => Math.min(max, Math.max(min, Math.round((v - min) / step) * step + min));
  const emit = (next: number) => {
    if (next === min || next === max) haptic.select();
    onChange(next);
  };
  const fromX = (x: number) => {
    'worklet';
    const raw = min + (x / width.get()) * (max - min);
    const next = Math.round(Math.min(max, Math.max(min, Math.round((raw - min) / step) * step + min)) * 10000) / 10000;
    if (next !== last.get()) {
      last.set(next);
      scheduleOnRN(emit, next);
    }
  };
  const pan = Gesture.Pan()
    .activeOffsetX([-4, 4])
    .failOffsetY([-12, 12])
    .onBegin(() => {
      scheduleOnRN(setDragging, true);
    })
    .onUpdate((e) => {
      fromX(e.x);
    })
    .onFinalize(() => {
      scheduleOnRN(setDragging, false);
    });
  const tap = Gesture.Tap().onEnd((e) => {
    fromX(e.x);
  });
  const fraction = (value - min) / (max - min || 1);
  return (
    <View style={{ gap: 2 }}>
      <Row between>
        <T k="sm" w="800" color={p.sub}>
          {label}
        </T>
        <T k="sm" w="900">
          {shown}
        </T>
      </Row>
      <GestureHandlerRootView>
        <GestureDetector gesture={Gesture.Race(pan, tap)}>
          <View
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={label}
            accessibilityValue={{ text: shown }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={(e) => {
              const next = snap(value + (e.nativeEvent.actionName === 'increment' ? step : -step));
              last.set(next);
              onChange(next);
            }}
            onLayout={(e) => {
              width.set(Math.max(1, e.nativeEvent.layout.width));
            }}
            style={{ height: 36, justifyContent: 'center' }}
          >
            <View
              style={{
                height: 8,
                borderRadius: 4,
                backgroundColor: p.track,
                overflow: 'hidden',
              }}
            >
              <View
                style={{
                  width: `${fraction * 100}%`,
                  height: '100%',
                  backgroundColor: color,
                }}
              />
            </View>
            {/* The thumb moves within the track, so at either end it stays inside it. */}
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 13,
                right: 13,
                top: 0,
                bottom: 0,
                justifyContent: 'center',
              }}
            >
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: `${fraction * 100}%`,
                  marginLeft: -13,
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  backgroundColor: '#ffffff',
                  borderWidth: 3,
                  borderColor: color,
                  boxShadow: dragging ? `0 0 0 6px ${color}33` : '0 2px 4px rgba(25,25,48,.25)',
                }}
              />
            </View>
          </View>
        </GestureDetector>
      </GestureHandlerRootView>
    </View>
  );
}
