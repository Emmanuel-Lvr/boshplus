import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, Text as RNText, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { MONO } from '@/components/code/CodeEditor';
import { Btn, KPill, Ms, Row, T, kp, type BtnProps } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SheetIn } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { isDark } from '@/theme';

/** The bar under every coding screen: Ollie on the left, the one thing to do next on the right. */
export function AskFoot({ onAsk, askLabel, ...btn }: BtnProps & { onAsk: () => void; askLabel: string }) {
  return (
    <Row gap={12} top>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={askLabel}
        onPress={() => {
          haptic.tap();
          onAsk();
        }}
      >
        {({ pressed }) => (
          <View style={{ width: 72, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1, backgroundColor: soft().track }}>
            <Image source={images.tutorAvatar} contentFit="contain" style={{ width: 40, height: 46 }} accessible={false} accessibilityIgnoresInvertColors />
          </View>
        )}
      </Pressable>
      <Btn tone="gold" flex {...btn} />
    </Row>
  );
}

/** A quiet lilac button with a picture, half a row wide. */
export function SoftBtn({ label, icon, onPress, disabled }: { label: string; icon: string; onPress: () => void; disabled?: boolean }) {
  const s = soft();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={{ flex: 1, minWidth: 0 }}
    >
      {({ pressed }) => (
        <View style={{ minHeight: 48, borderRadius: 16, paddingHorizontal: 12, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.45 : pressed ? 0.7 : 1, backgroundColor: s.track }}>
          <Ms name={icon} size={21} color={s.ink} />
          <T size={15} lh={20} w="900" color={s.ink} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ flexShrink: 1 }}>
            {label}
          </T>
        </View>
      )}
    </Pressable>
  );
}

/** White paper with a heading and something small on its right: what a program printed. */
export function OutputCard({ title, right, children, style }: { title: string; right?: ReactNode; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ borderRadius: 20, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14, backgroundColor: kp().card, marginBottom: 4, boxShadow: `0 4px 0 0 ${soft().lip}` }, style]}>
      <Row between gap={10} style={{ minHeight: 28 }}>
        <T size={16} lh={21} w="900" accessibilityRole="header">
          {title}
        </T>
        {right}
      </Row>
      {children}
    </View>
  );
}

/** A small word with a picture, for the corner of a card ("Finished"). */
export function Stamp({ icon, label, color }: { icon?: string; label: string; color: string }) {
  return (
    <Row gap={5}>
      {icon ? <Ms name={icon} fill size={21} color={color} /> : null}
      <T size={14} lh={19} w="800" color={color}>
        {label}
      </T>
    </Row>
  );
}

/** Green for "you did it", solid in both themes (it slides over the page). */
export const winInk = () => (isDark() ? { bg: '#12382a', ink: '#8df0c0', lip: '#1d5a42' } : { bg: '#dcf7e6', ink: '#0c5f2c', lip: '#9ed8b4' });

/** Rose for "not this time", solid too. */
const loseInk = () => (isDark() ? { bg: '#3d1524', ink: '#ff9db0', lip: '#5a2436' } : { bg: '#ffe1e6', ink: '#a8123a', lip: '#f0b3bf' });

/** The sheet that slides up when a task or question is answered: green when it is right, rose when it is not. */
export function WinSheet({ title, xp, lost, picture, children, label, onPress, second, onHeight }: { title: string; xp: number; lost?: boolean; picture?: boolean; children?: ReactNode; label: string; onPress: () => void; second?: ReactNode; onHeight?: (h: number) => void }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const c = lost ? loseInk() : winInk();
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
      <SheetIn>
        <View onLayout={(e) => onHeight?.(e.nativeEvent.layout.height)} style={{ borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 16, paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 14) + 4, gap: 12, backgroundColor: c.bg, boxShadow: `0 -4px 0 0 ${c.lip}` }}>
          <Row gap={12} accessibilityRole="alert">
            {picture ? <Image source={lost ? images.oops : images.celebrate} contentFit="contain" style={{ width: 70, height: 78 }} accessible={false} accessibilityIgnoresInvertColors /> : null}
            <T size={25} lh={32} w="900" color={c.ink} accessibilityRole="header" style={{ flex: 1 }}>
              {title}
            </T>
            {xp > 0 ? <KPill xp label={`+${xp} XP`} accessibilityLabel={t('tl.xpA11y', { n: xp })} /> : null}
          </Row>
          {children}
          <View>
            <Btn tone="gold" label={label} onPress={onPress} />
            {second}
          </View>
        </View>
      </SheetIn>
    </View>
  );
}

/** Code words inside a sentence or a card, in the editor's letters. */
export const Mono = ({ children, size = 15, color, center, lines }: { children: ReactNode; size?: number; color?: string; center?: boolean; lines?: number }) => (
  <RNText numberOfLines={lines} adjustsFontSizeToFit={lines === 1} minimumFontScale={0.7} maxFontSizeMultiplier={1.25} style={{ fontFamily: MONO, fontWeight: '700', fontSize: size, lineHeight: Math.round(size * 1.4), color: color ?? kp().text, textAlign: center ? 'center' : 'left' }}>
    {children}
  </RNText>
);
