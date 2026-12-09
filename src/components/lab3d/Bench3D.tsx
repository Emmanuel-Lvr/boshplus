import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Ms, T, kp } from '@/components/kit';
import { haptic } from '@/lib/haptics';
import { splitHud, type BenchCommand, type BenchState } from '@/lab3d/bench';
import { kitFor } from '@/lab3d/practicals';

import { BenchControls } from './BenchControls';
import { Lab3DView, type Lab3DHandle } from './Lab3DView';

/** The glass reading laid over the 3D view: "VOLUME 12.45 cm³". */
export function GlassReading({ state }: { state: BenchState | null }) {
  if (!state?.hud) return null;
  const { name, unit } = splitHud(state.hud);
  return (
    <View pointerEvents="none" accessible accessibilityLabel={`${name}: ${state.reading} ${unit}`} style={{ position: 'absolute', left: 12, top: 12, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.82)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.9)', boxShadow: '0 4px 14px rgba(20,24,40,0.18)' }}>
      <T k="tag" w="900" color="#5B6070" style={{ fontSize: 10, letterSpacing: 0.8 }}>
        {name.toUpperCase()}
      </T>
      <T k="b" w="900" size={20} lh={24} color="#1D2030" style={{ fontVariant: ['tabular-nums'] }}>
        {`${state.reading}${unit ? ` ${unit}` : ''}`}
      </T>
    </View>
  );
}

/** A round glass button on the 3D view (labels, full screen). */
export function GlassButton({ icon, label, on, onPress }: { icon: string; label: string; on?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={on === undefined ? undefined : { selected: on }}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      hitSlop={4}
      style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? 'rgba(90,75,209,0.92)' : 'rgba(255,255,255,0.82)', boxShadow: '0 4px 12px rgba(20,24,40,0.18)' }}
    >
      <Ms name={icon} size={20} color={on ? '#FFFFFF' : '#2B2F3A'} />
    </Pressable>
  );
}

/**
 * A command the practical sends to the model when something happens in it: `id` changes each time it should be sent
 * (a drop's count, a new length), and it only goes when `key` is the instrument on the bench. `initial` sends it once the
 * bench is up as well (to set the model to match the practical); otherwise only later changes are sent.
 */
export interface BenchDrive {
  key: string;
  id: string | number;
  cmd: BenchCommand;
  initial?: boolean;
}

/**
 * The 3D bench at the top of a practical (canvas "Practical Lab in 3D"): the practical's real instruments in 3D, the
 * reading in a glass card, its other instruments to switch between, and the instrument's own controls. Full screen
 * opens the instrument viewer. `onGrab` says when a finger is on the model, so the screen can stop scrolling meanwhile.
 */
export function Bench3D({
  practicalId,
  height = 300,
  onGrab,
  onState,
  drive,
  companion,
}: {
  practicalId: string;
  height?: number;
  onGrab?: (grabbing: boolean) => void;
  onState?: (s: BenchState) => void;
  /** Moves the practical makes on the model (a drop, a swirl, a new length). */
  drive?: BenchDrive[];
  /** Beside a practical with its own readings: the model's reading and status stay hidden so the two never disagree. */
  companion?: boolean;
}) {
  const p = kp();
  const router = useRouter();
  const kit = kitFor(practicalId);
  const [key, setKey] = useState(kit[0]?.key ?? 'titration');
  const [state, setState] = useState<BenchState | null>(null);
  const [labels, setLabels] = useState(true);
  const view = useRef<Lab3DHandle>(null);
  const [ready, setReady] = useState(false);
  const sent = useRef<Record<string, string | number>>({});
  const driveKey = (drive ?? []).map((d) => `${d.key}:${d.id}`).join('|');
  useEffect(() => {
    if (!ready || !drive) return;
    drive.forEach((d, i) => {
      const slot = `${i}`;
      const had = slot in sent.current;
      if (had && sent.current[slot] === d.id) return;
      sent.current[slot] = d.id;
      if ((had || d.initial) && d.key === key) view.current?.send(d.cmd);
    });
    // driveKey stands for the drive list's contents.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driveKey, ready, key]);
  if (kit.length === 0) return null;
  const current = kit.find((k) => k.key === key) ?? kit[0];
  // The state shown is for the instrument on the bench (a late message from the last one is not shown).
  const live = state && state.key === key ? state : null;

  return (
    <View style={{ borderRadius: 22, backgroundColor: p.card, boxShadow: `0 5px 0 0 ${p.line}`, overflow: 'hidden' }}>
      <View onTouchStart={() => onGrab?.(true)} onTouchEnd={() => onGrab?.(false)} onTouchCancel={() => onGrab?.(false)}>
        <Lab3DView
          ref={view}
          instrument={key}
          labels={labels}
          style={{ height }}
          onReady={() => setReady(true)}
          onState={(s) => {
            setState(s);
            onState?.(s);
          }}
        />
        {companion ? null : <GlassReading state={live} />}
        <View style={{ position: 'absolute', right: 12, top: 12, gap: 8 }}>
          <GlassButton icon="open_in_full" label={`Open the ${current.title.toLowerCase()} full screen`} onPress={() => router.push(`/study-tools/lab3d/${key}` as Href)} />
          <GlassButton icon="label" label="Part labels" on={labels} onPress={() => setLabels((v) => !v)} />
          <GlassButton icon="restart_alt" label="Reset the model" onPress={() => view.current?.send({ type: 'reset' })} />
        </View>
        <View pointerEvents="none" style={{ position: 'absolute', left: 12, bottom: 10, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: 'rgba(29,32,48,0.62)' }}>
          <T k="tag" w="800" color="#FFFFFF" style={{ fontSize: 10, letterSpacing: 0.6 }}>
            3D · DRAG TO TURN · PINCH TO ZOOM
          </T>
        </View>
      </View>

      <View style={{ padding: 14, gap: 12 }}>
        <View style={{ gap: 2 }}>
          <T k="tag" w="900" color={p.sub} style={{ letterSpacing: 0.8 }}>
            On the 3D bench
          </T>
          <T k="b" w="900" size={17} lh={22}>
            {current.title}
          </T>
          {live?.status && !companion ? (
            <T k="sm" color={p.sub} accessibilityLiveRegion="polite">
              {live.status}
            </T>
          ) : null}
        </View>

        {kit.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} accessibilityRole="tablist">
            {kit.map((k) => {
              const on = k.key === key;
              return (
                <Pressable
                  key={k.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={k.title}
                  onPress={() => {
                    haptic.select();
                    setKey(k.key);
                  }}
                  style={{ width: 76, alignItems: 'center', gap: 4, padding: 6, borderRadius: 14, borderWidth: 2, borderColor: on ? p.primary : p.line, backgroundColor: on ? p.tint : p.card }}
                >
                  <Image source={k.thumb} contentFit="cover" style={{ width: 60, height: 48, borderRadius: 8 }} accessibilityIgnoresInvertColors />
                  <T k="tag" w="800" color={on ? p.primary : p.sub} numberOfLines={1} style={{ textTransform: 'none', fontSize: 11 }}>
                    {k.title.split(' ')[0]}
                  </T>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {live ? <BenchControls compact controls={live.controls} onPress={(label) => view.current?.send({ type: 'press', label })} onRange={(index, value) => view.current?.send({ type: 'range', index, value })} /> : null}
      </View>
    </View>
  );
}
