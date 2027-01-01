import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { images } from '@/assets';
import { Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { OllieSays, ToolPage, toolInk } from '@/components/tools/ToolKit';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { MAX_STEPS } from '@/lib/code-trace';
import type { SlowBox, SlowFrame } from '@/studytools/code/slow';

import { CodeCard } from './CodeCard';
import { Mono } from './parts';

const BOX_H = 100;

/** A cardboard box with a variable's name on it. A new value drops in from above. */
function Cardboard({ box, at }: { box: SlowBox; /** Which step this is, so the same value put in twice still drops twice. */ at: number }) {
  const t = useT();
  const calm = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (!box.fresh || calm) return;
    v.value = -58;
    v.value = withSequence(withTiming(5, { duration: 240, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 160 }));
  }, [at, box.fresh, calm, v]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: v.value }], opacity: v.value < -50 ? 0 : 1 }));
  const long = box.value.length > 7;
  const w = long ? 268 : 124;
  const size = long ? 18 : box.value.length > 4 ? 20 : 30;
  return (
    <View accessible accessibilityLabel={t('tl.code.slow.boxA11y', { name: box.name, value: box.value })} style={{ width: w, alignItems: 'center' }}>
      <View style={{ width: w, height: BOX_H }}>
        <Svg width={w} height={BOX_H} viewBox={`0 0 ${w} ${BOX_H}`} style={{ position: 'absolute' }}>
          <Path d={`M12 28L0 15l19-7 14 16zM${w - 12} 28l12-13-19-7-14 16z`} fill="#a8692f" />
          <Path d={`M12 26h${w - 24}v66a6 6 0 0 1-6 6H18a6 6 0 0 1-6-6z`} fill="#c98a4a" />
          <Path d={`M12 26h${w - 24}v8H12z`} fill="#a8692f" />
        </Svg>
        <Animated.View style={[{ position: 'absolute', left: 24, right: 24, top: 40, height: 50, borderRadius: 12, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff' }, anim]}>
          <Mono size={size} color="#191930" center lines={1}>
            {box.value}
          </Mono>
        </Animated.View>
      </View>
      <Mono size={17} center lines={1}>
        {box.name}
      </Mono>
    </View>
  );
}

/** A round-cornered arrow at the foot: the big gold one goes on, the lilac one goes back. */
function Step({ icon, label, big, disabled, onPress }: { icon: string; label: string; big?: boolean; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        haptic.select();
        onPress();
      }}
    >
      {({ pressed }) => (
        <View style={{ width: big ? 76 : 62, height: big ? 60 : 54, borderRadius: 20, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1, backgroundColor: big ? '#FFC93C' : soft().track, marginBottom: big ? 5 : 0, top: pressed ? 3 : 0, boxShadow: big && !pressed ? '0 5px 0 0 #d9a313' : undefined }}>
          <Ms name={icon} size={30} color={big ? '#3f2f00' : soft().ink} />
        </View>
      )}
    </Pressable>
  );
}

/** Slow motion: the student's own program, one line at a time, with every value dropping into its box. */
export function SlowMotion({ code, name, frames, cut, onClose }: { code: string; name: string; frames: SlowFrame[]; /** The run was longer than what is shown. */ cut: boolean; onClose: () => void }) {
  const t = useT();
  const p = kp();
  const c = toolInk();
  const [at, setAt] = useState(0);
  const frame = frames[at];
  const last = at === frames.length - 1;
  const printed = frame.out.slice(-4);
  return (
    <View accessibilityViewIsModal style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 5 }}>
      <ToolPage
        title={t('tl.code.slow.title')}
        onBack={onClose}
        footer={
          <Row between>
            <T size={16} lh={22} w="900" accessibilityLiveRegion="none">
              {t('tl.code.slow.step', { n: at + 1, total: frames.length })}
            </T>
            <Row gap={12}>
              <Step icon="arrow_back" label={t('tl.code.slow.previous')} disabled={at === 0} onPress={() => setAt((n) => Math.max(0, n - 1))} />
              <Step icon={last ? 'check' : 'arrow_forward'} label={last ? t('tl.code.finished') : t('tl.code.slow.next')} big disabled={false} onPress={() => (last ? onClose() : setAt((n) => n + 1))} />
            </Row>
          </Row>
        }
      >
        <CodeCard code={code} grammar="python" language="python" name={name} size={16} rowHeight={34} running={frame.line} maxRows={7} />

        <View style={{ marginTop: 16, borderRadius: 20, paddingVertical: 12, paddingHorizontal: 6, minHeight: 124, justifyContent: 'center', backgroundColor: c.stage }}>
          {frame.fn ? (
            <T size={14} lh={19} w="900" center color={soft().ink} style={{ marginBottom: 6 }}>
              {t('tl.code.slow.inside', { fn: frame.fn })}
            </T>
          ) : null}
          {frame.boxes.length === 0 ? (
            <T size={15} lh={21} w="700" center color={p.sub} style={{ paddingHorizontal: 16 }}>
              {t('tl.code.slow.noBoxes')}
            </T>
          ) : (
            <Row wrap center gap={14}>
              {frame.boxes.map((box) => (
                <Cardboard key={`${frame.fn}:${box.name}`} box={box} at={at} />
              ))}
            </Row>
          )}
        </View>

        <Row gap={12} style={{ marginTop: 16, minHeight: 58, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: p.card, marginBottom: 4, boxShadow: `0 4px 0 0 ${soft().lip}` }}>
          <T size={16} lh={21} w="900" style={{ flex: 1 }}>
            {t('tl.code.output')}
          </T>
          <View style={{ flexShrink: 1, maxWidth: '68%', alignItems: 'flex-end' }}>
            {printed.map((line, i) => (
              <Mono key={i} size={17} color={c.ok} lines={2}>
                {line === '' ? ' ' : line}
              </Mono>
            ))}
          </View>
        </Row>

        <View style={{ marginTop: 16 }}>
          <OllieSays picture={images.tutorAvatar} size={62} text={frame.say} />
        </View>
        {last && cut ? (
          <T size={14} lh={20} w="700" color={p.sub} style={{ marginTop: 10 }}>
            {t('tl.code.slow.cut', { n: MAX_STEPS })}
          </T>
        ) : null}
      </ToolPage>
    </View>
  );
}
