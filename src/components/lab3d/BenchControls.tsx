import { Pressable, View } from 'react-native';

import { K, Ms, T, kp } from '@/components/kit';
import { haptic } from '@/lib/haptics';
import type { BenchControl } from '@/lab3d/bench';

/** One step of a range control: ten steps from end to end, rounded to the control's own step. */
function stepOf(c: Extract<BenchControl, { t: 'range' }>): number {
  const raw = (c.max - c.min) / 10;
  return Math.max(c.step, Math.round(raw / c.step) * c.step);
}

/** A range control as − value + (big enough to tap, and read out as an adjustable control). */
function RangeStepper({ c, onChange }: { c: Extract<BenchControl, { t: 'range' }>; onChange: (index: number, value: number) => void }) {
  const p = kp();
  const step = stepOf(c);
  const set = (v: number) => {
    const next = Math.min(c.max, Math.max(c.min, Number(v.toFixed(6))));
    if (next === c.value) return;
    haptic.select();
    onChange(c.index, next);
  };
  const pct = c.max > c.min ? (c.value - c.min) / (c.max - c.min) : 0;
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={c.label}
      accessibilityValue={{ text: c.text || String(c.value) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => set(c.value + (e.nativeEvent.actionName === 'increment' ? step : -step))}
      style={{ gap: 6 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T k="tag" w="800" color={p.sub} style={{ textTransform: 'none', fontSize: 12 }}>
          {c.label}
        </T>
        <T k="b" w="900" size={15} color={p.primary} style={{ fontVariant: ['tabular-nums'] }}>
          {c.text}
        </T>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Pressable accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onPress={() => set(c.value - step)} hitSlop={6} style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: p.tint }}>
          <Ms name="remove" size={22} color={p.primary} />
        </Pressable>
        <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: p.line, overflow: 'hidden' }}>
          <View style={{ width: `${Math.round(pct * 100)}%`, height: 8, borderRadius: 4, backgroundColor: p.primary }} />
        </View>
        <Pressable accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onPress={() => set(c.value + step)} hitSlop={6} style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: p.tint }}>
          <Ms name="add" size={22} color={p.primary} />
        </Pressable>
      </View>
    </View>
  );
}

/**
 * The instrument's own controls, drawn by the app from what the 3D bench reports: buttons ("+1 drop", "Release") and
 * ranges ("Length l"). Pressing one works the model on the bench.
 */
export function BenchControls({ controls, onPress, onRange, compact }: { controls: BenchControl[]; onPress: (label: string) => void; onRange: (index: number, value: number) => void; compact?: boolean }) {
  const p = kp();
  if (controls.length === 0) return null;
  return (
    <View style={{ gap: compact ? 10 : 14 }}>
      {controls.map((c) =>
        c.t === 'range' ? (
          <RangeStepper key={`r${c.index}`} c={c} onChange={onRange} />
        ) : (
          <View key={`b${c.index}`} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {c.items.map((b) => (
              <Pressable
                key={b.label}
                accessibilityRole="button"
                accessibilityLabel={b.label}
                onPress={() => {
                  haptic.tap();
                  onPress(b.label);
                }}
                style={({ pressed }) => ({
                  minHeight: 44,
                  paddingHorizontal: 14,
                  borderRadius: 14,
                  justifyContent: 'center',
                  backgroundColor: b.main ? p.primary : p.card,
                  borderWidth: b.main ? 0 : 1.5,
                  borderColor: p.line,
                  boxShadow: `0 ${pressed ? 1 : 3}px 0 0 ${b.main ? K.violet : p.line}`,
                  transform: [{ translateY: pressed ? 2 : 0 }],
                })}
              >
                <T k="b" w="900" size={14} color={b.main ? '#FFFFFF' : p.text}>
                  {b.label}
                </T>
              </Pressable>
            ))}
          </View>
        ),
      )}
    </View>
  );
}
