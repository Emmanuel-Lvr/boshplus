import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { T, kp, usePressed } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Icon } from '@/components/ui/Icon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import type { Cheer } from '@/rooms/constants';
import { CHEER_LABEL, CHEER_ORDER } from '@/rooms/format';
import { isDark } from '@/theme';

import { CheerPicture } from './art';
import { useGlide } from './glide';

/** The one thing the room is saying, and a line under it. */
export function PanelLine({ title, sub, dot, right }: { title: string; sub?: string | null; dot?: string; right?: React.ReactNode }) {
  return (
    <View style={{ minHeight: 48, flexDirection: 'row', gap: 10 }}>
      <Animated.View key={title} entering={FadeIn.duration(350)} accessibilityLiveRegion="polite" style={{ flex: 1, justifyContent: sub ? undefined : 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {dot ? <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: dot }} /> : null}
          <T size={19} lh={25} w="900" style={{ flexShrink: 1 }}>
            {title}
          </T>
        </View>
        {sub ? (
          <T size={15} lh={20} w="700" color={kp().sub} style={{ marginTop: 2 }}>
            {sub}
          </T>
        ) : null}
      </Animated.View>
      {right}
    </View>
  );
}

/** A quiet second button, two of them side by side on a line. */
export function SoftBtn({ label, icon, onPress, disabled }: { label: string; icon?: string; onPress: () => void; disabled?: boolean }) {
  const { pressed, ...press } = usePressed();
  const dark = isDark();
  const ink = dark ? '#c9b6ff' : '#4a2bd1';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      {...press}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={{ flex: 1, minHeight: 48, borderRadius: 16, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: dark ? '#322a5e' : '#e6deff', opacity: disabled ? 0.5 : pressed ? 0.75 : 1 }}
    >
      {icon ? <Icon name={icon} size={20} color={ink} /> : null}
      <T size={15} lh={20} w="900" color={ink} numberOfLines={1} style={{ flexShrink: 1 }}>
        {label}
      </T>
    </Pressable>
  );
}

/** The five ready-made cheers. They rest for three seconds after one is sent, as the server would ignore a second. */
export function CheerRow({ onCheer, resting, off }: { onCheer: (kind: Cheer, index: number) => void; resting: boolean; off?: boolean }) {
  const t = useT();
  const o = useGlide(off ? 0.38 : resting ? 0.4 : 1, { ms: 300 });
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  const p = kp();
  return (
    <Animated.View style={[{ flexDirection: 'row', marginHorizontal: -12 }, style]}>
      {CHEER_ORDER.map((kind, i) => {
        const label = t(CHEER_LABEL[kind]);
        return (
          <Pressable
            key={kind}
            accessibilityRole="button"
            accessibilityLabel={t('sr.cheerA11y', { cheer: label })}
            accessibilityState={{ disabled: resting || !!off }}
            disabled={resting || off}
            onPress={() => {
              haptic.tap();
              onCheer(kind, i);
            }}
            style={{ flex: 1, alignItems: 'center', gap: 7 }}
          >
            {({ pressed }) => (
              <>
                <View style={[{ width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: p.card, marginBottom: 1 }, pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 4px 0 0 ${soft().lip}` }]}>
                  <CheerPicture kind={kind} size={30} />
                </View>
                <T size={13} lh={17} w="800" center numberOfLines={1} maxFontSizeMultiplier={1.15}>
                  {label}
                </T>
              </>
            )}
          </Pressable>
        );
      })}
    </Animated.View>
  );
}

/** No signal, or the signal is back: said in a strip, because the room itself still looks fine. */
export function SignalStrip({ ok, title, sub }: { ok: boolean; title: string; sub: string }) {
  const p = kp();
  const dark = isDark();
  const [bg, ink, disc] = ok ? (dark ? [p.mintBg, p.mintInk, '#11803c'] : ['#d7f5e6', '#04694b', '#11803c']) : dark ? [p.goldBg, p.goldInk, '#a36a00'] : ['#fff1c9', '#5c4300', '#a36a00'];
  return (
    <View accessibilityLiveRegion="polite" style={{ minHeight: 64, borderRadius: 18, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: bg }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: disc }}>
        <Icon name={ok ? 'check' : 'wifi_off'} size={24} color="#fff" />
      </View>
      <View style={{ flex: 1 }}>
        <T size={17} lh={22} w="900" color={ink}>
          {title}
        </T>
        <T size={15} lh={19} w="700" color={ink}>
          {sub}
        </T>
      </View>
    </View>
  );
}

function Letter({ letter, index, hop }: { letter: string; index: number; hop: number }) {
  const calm = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (hop === 0 || calm) return;
    v.value = withDelay(index * 55, withSequence(withTiming(-9, { duration: 170 }), withTiming(0, { duration: 250 })));
  }, [calm, hop, index, v]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: v.value }] }));
  return (
    <Animated.View style={[{ marginLeft: index === 3 ? 9 : 0 }, style]}>
      <T size={27} lh={33} w="900" maxFontSizeMultiplier={1.1} style={{ letterSpacing: 2 }}>
        {letter}
      </T>
    </Animated.View>
  );
}

/** The room's code, ready to send. Its letters hop, one after another, when it is copied. */
export function CodeCard({ code, copied, hops, onCopy, onSend }: { code: string; copied: boolean; hops: number; onCopy: () => void; onSend: () => void }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const send = usePressed();
  const copy = usePressed();
  return (
    <View style={{ minHeight: 68, marginBottom: 4, paddingVertical: 8, paddingLeft: 16, paddingRight: 10, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${s.lip}` }}>
      <View accessible accessibilityLabel={`${t('sr.code')} ${code.split('').join(' ')}`} style={{ flex: 1 }}>
        <T size={13} lh={17} w="800" color={p.sub} numberOfLines={1}>
          {copied ? t('sr.copied') : t('sr.code')}
        </T>
        <View style={{ flexDirection: 'row' }}>
          {code.split('').map((l, i) => (
            <Letter key={i} letter={l} index={i} hop={hops} />
          ))}
        </View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={copied ? t('sr.copied') : t('sr.copy')} onPress={onCopy} onPressIn={copy.onPressIn} onPressOut={copy.onPressOut} style={{ width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: isDark() ? '#322a5e' : '#e6deff', opacity: copy.pressed ? 0.7 : 1 }}>
        <Icon name={copied ? 'check' : 'content_copy'} size={22} color={s.ink} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t('sr.share')} onPress={onSend} onPressIn={send.onPressIn} onPressOut={send.onPressOut} style={{ height: 46, borderRadius: 15, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#7c4dff', opacity: send.pressed ? 0.8 : 1 }}>
        <Icon name="ios_share" size={20} color="#fff" />
        <T size={15} lh={20} w="900" color="#fff" maxFontSizeMultiplier={1.15}>
          {t('sr.send')}
        </T>
      </Pressable>
    </View>
  );
}

function Dot({ index }: { index: number }) {
  const calm = useReducedMotion();
  const v = useSharedValue(calm ? 1 : 0.3);
  useEffect(() => {
    if (calm) return;
    v.value = withDelay(index * 200, withRepeat(withSequence(withTiming(1, { duration: 450 }), withTiming(0.3, { duration: 450 }), withTiming(0.3, { duration: 600 })), -1, false));
  }, [calm, index, v]);
  const style = useAnimatedStyle(() => ({ opacity: v.value }));
  return <Animated.View style={[{ width: 8, height: 8, borderRadius: 4, backgroundColor: soft().ink }, style]} />;
}

/** Where a guest sees who will start the timer. */
export function WaitingFor({ text, moving }: { text: string; moving: boolean }) {
  return (
    <View accessibilityLiveRegion="polite" style={{ minHeight: 54, borderRadius: 16, paddingVertical: 8, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: isDark() ? '#322a5e' : '#e6deff' }}>
      {moving ? (
        <View style={{ flexDirection: 'row', gap: 5 }}>
          {[0, 1, 2].map((i) => (
            <Dot key={i} index={i} />
          ))}
        </View>
      ) : null}
      <T size={16} lh={21} w="900" color={isDark() ? '#c9b6ff' : '#4a2bd1'} center style={{ flexShrink: 1 }}>
        {text}
      </T>
    </View>
  );
}

/** "Tell me when it is break time": asked once, and explained when the phone's own settings say no. */
export function AlertRow({ off, onAllow }: { off: boolean; onAllow: () => void }) {
  const t = useT();
  const p = kp();
  const ink = isDark() ? '#c9b6ff' : '#4a2bd1';
  return (
    <View style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 4 }}>
      <Icon name={off ? 'notifications_off' : 'notifications'} size={22} color={ink} />
      <T size={off ? 13 : 14} lh={18} w="700" color={p.sub} style={{ flex: 1 }}>
        {off ? t('sr.alertOff') : t('sr.alertAsk')}
      </T>
      {off ? null : (
        <Pressable accessibilityRole="button" accessibilityLabel={t('sr.alertA11y')} onPress={onAllow} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 }}>
          <T size={15} lh={20} w="900" color={ink}>
            {t('sr.alertAllow')}
          </T>
        </Pressable>
      )}
    </View>
  );
}

/** Something the student asked for did not work. */
export function Problem({ text }: { text: string }) {
  const p = kp();
  return (
    <View accessibilityRole="alert" style={{ borderRadius: 16, padding: 12, backgroundColor: p.roseBg }}>
      <T size={14} lh={19} w="700" color={p.roseInk}>
        {text}
      </T>
    </View>
  );
}
