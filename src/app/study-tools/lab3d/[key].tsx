import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';

import { Col, Ms, T, kp } from '@/components/kit';
import { BenchControls } from '@/components/lab3d/BenchControls';
import { GlassButton, GlassReading } from '@/components/lab3d/Bench3D';
import { Lab3DView, type Lab3DHandle } from '@/components/lab3d/Lab3DView';
import { OllieTip } from '@/components/lab/engine';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { haptic } from '@/lib/haptics';
import type { BenchState } from '@/lab3d/bench';
import { findPractical } from '@/lab/catalogue';
import { findInstrument, INSTRUMENTS } from '@/lab3d/instruments';
import { practicalsUsing } from '@/lab3d/practicals';

/**
 * One instrument in 3D, full width (canvas "3D Virtual Lab", Instrument Studio): turn it and zoom in, work its controls,
 * tap a part to learn what it does, read the mistakes students make with it, and open the practicals that use it.
 */
export default function Lab3DViewer() {
  useToolUsed('practical');
  const { key } = useLocalSearchParams<{ key?: string }>();
  const p = kp();
  const router = useRouter();
  const { height: screenH } = useWindowDimensions();
  const info = findInstrument(key);
  const view = useRef<Lab3DHandle>(null);
  const [state, setState] = useState<BenchState | null>(null);
  const [labels, setLabels] = useState(true);
  const [spin, setSpin] = useState(false);
  const [grab, setGrab] = useState(false);

  if (!info) {
    return (
      <ToolScreen title="Instrument not found" fallback="/study-tools/lab3d">
        <View style={{ padding: 16 }}>
          <T k="b">This instrument is not on the 3D bench. Go back and pick another one.</T>
        </View>
      </ToolScreen>
    );
  }

  const live = state && state.key === info.key ? state : null;
  const at = INSTRUMENTS.findIndex((i) => i.key === info.key);
  const prev = INSTRUMENTS[(at - 1 + INSTRUMENTS.length) % INSTRUMENTS.length];
  const next = INSTRUMENTS[(at + 1) % INSTRUMENTS.length];
  const used = practicalsUsing(info.key)
    .map((id) => findPractical(id))
    .filter((x): x is NonNullable<typeof x> => !!x);
  const go = (href: Href) => {
    haptic.tap();
    router.push(href);
  };

  return (
    <ToolScreen title={info.title} subtitle={`${info.lab.charAt(0).toUpperCase()}${info.lab.slice(1)} · ${info.small}`} fallback="/study-tools/lab3d" scrollEnabled={!grab}>
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
        <View style={{ borderRadius: 24, overflow: 'hidden', boxShadow: `0 5px 0 0 ${p.line}` }} onTouchStart={() => setGrab(true)} onTouchEnd={() => setGrab(false)} onTouchCancel={() => setGrab(false)}>
          <Lab3DView ref={view} key={info.key} instrument={info.key} labels={labels} bottomInset={56} style={{ height: Math.round(Math.min(560, Math.max(340, screenH * 0.52))) }} onState={setState} />
          <GlassReading state={live} />
          <View style={{ position: 'absolute', right: 12, top: 12, gap: 8 }}>
            <GlassButton icon="label" label="Part labels" on={labels} onPress={() => setLabels((v) => !v)} />
            <GlassButton
              icon="360"
              label="Turn slowly on its own"
              on={spin}
              onPress={() => {
                const on = !spin;
                setSpin(on);
                view.current?.send({ type: 'spin', on });
              }}
            />
            <GlassButton icon="restart_alt" label="Reset the model" onPress={() => view.current?.send({ type: 'reset' })} />
          </View>
          <View style={{ position: 'absolute', left: 12, right: 12, bottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <GlassButton icon="chevron_left" label={`Previous: ${prev.title}`} onPress={() => router.replace(`/study-tools/lab3d/${prev.key}` as Href)} />
            <View pointerEvents="none" style={{ paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: 'rgba(29,32,48,0.62)' }}>
              <T k="tag" w="800" color="#FFFFFF" style={{ fontSize: 10, letterSpacing: 0.6 }}>
                {`${at + 1} OF ${INSTRUMENTS.length} · DRAG · PINCH`}
              </T>
            </View>
            <GlassButton icon="chevron_right" label={`Next: ${next.title}`} onPress={() => router.replace(`/study-tools/lab3d/${next.key}` as Href)} />
          </View>
        </View>

        {live?.status ? (
          <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: p.tint }}>
            <Ms name="info" size={20} color={p.primary} />
            <T k="b" w="700" style={{ flex: 1 }}>
              {live.status}
            </T>
          </View>
        ) : null}

        {live && live.controls.length > 0 ? (
          <View style={{ padding: 14, borderRadius: 18, backgroundColor: p.card, gap: 10, boxShadow: `0 4px 0 0 ${p.line}` }}>
            <T k="tag" w="900" color={p.sub} style={{ letterSpacing: 0.8 }}>
              Work the instrument
            </T>
            <BenchControls controls={live.controls} onPress={(label) => view.current?.send({ type: 'press', label })} onRange={(index, value) => view.current?.send({ type: 'range', index, value })} />
          </View>
        ) : null}

        {live?.desc ? (
          <T k="b" color={p.text} style={{ lineHeight: 22 }}>
            {live.desc}
          </T>
        ) : null}

        {live && live.parts.length > 0 ? (
          <Col gap={10}>
            <T k="h3" accessibilityRole="header">
              Its parts
            </T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {live.parts.map((part, i) => {
                const on = live.selected === i;
                return (
                  <Pressable
                    key={`${part}${i}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      haptic.select();
                      view.current?.send({ type: 'part', index: i });
                    }}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5, borderColor: on ? p.primary : p.line, backgroundColor: on ? p.tint : p.card }}
                  >
                    <View style={{ width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? p.primary : p.line }}>
                      <T k="tag" w="900" color={on ? '#FFFFFF' : p.sub} style={{ fontSize: 10 }}>
                        {i + 1}
                      </T>
                    </View>
                    <T k="b" w="800" size={14} color={on ? p.primary : p.text}>
                      {part}
                    </T>
                  </Pressable>
                );
              })}
            </View>
            {live.partInfo ? (
              <View accessibilityLiveRegion="polite" style={{ padding: 12, borderRadius: 14, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line }}>
                <T k="b">{live.partInfo}</T>
              </View>
            ) : null}
          </Col>
        ) : null}

        {live && live.mistakes.length > 0 ? <OllieTip text={`Mistakes examiners see: ${live.mistakes.join(' ')}`} /> : null}

        {used.length > 0 ? (
          <Col gap={10}>
            <T k="h3" accessibilityRole="header">
              Practicals that use it
            </T>
            {used.map((x) => (
              <Pressable
                key={x.id}
                accessibilityRole="button"
                accessibilityLabel={`${x.title}. Open the briefing.`}
                onPress={() => go(`/study-tools/practical/brief?id=${x.id}` as Href)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, padding: 10, borderRadius: 14, backgroundColor: p.card, boxShadow: `0 3px 0 0 ${p.line}` }}
              >
                <Image source={info.thumb} contentFit="cover" style={{ width: 40, height: 40, borderRadius: 10 }} accessibilityIgnoresInvertColors />
                <Col gap={1} f1>
                  <T k="b" w="800" size={15} lh={19}>
                    {x.title}
                  </T>
                  <T k="sm" color={p.sub} numberOfLines={1}>
                    {`${x.level === 'o' ? 'O Level' : 'A Level'} · ${x.desc}`}
                  </T>
                </Col>
                <Ms name="chevron_right" size={22} color={p.primary} />
              </Pressable>
            ))}
          </Col>
        ) : null}
      </Col>
    </ToolScreen>
  );
}
