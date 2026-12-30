import { Image, type ImageSource } from 'expo-image';
import type { ReactNode } from 'react';
import { Platform, Pressable, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { Icon } from '@/components/ui/Icon';
import { haptic } from '@/lib/haptics';
import { mathsRuns } from '@/lib/maths-runs';
import { isDark } from '@/theme';

import { Bar, Row, T, kp, type TProps } from './index';
import { soft } from './soft';

/** The parts the lesson, quiz and result screens share (canvas "BoshPlus Lesson + Quiz redesign"). */

export const MATHS_FONT = Platform.select({ ios: 'System', default: 'sans-serif' });
/** As heavy as the words around it: bold beside bold, regular inside reading text. */
const mathsStyle = (light: boolean): TextStyle => ({ fontFamily: MATHS_FONT, fontWeight: light ? '500' : '700' });

/** Text with `**bold**` in it, its maths drawn in the phone's own font so every power is one size. */
export function Rich({ text, mathsColor, boldWeight = '900', ...rest }: Omit<TProps, 'children'> & { text: string; mathsColor?: string; boldWeight?: TProps['w'] }) {
  const inner = { k: rest.k, size: rest.size, lh: rest.lh, color: rest.color, maxFontSizeMultiplier: rest.maxFontSizeMultiplier };
  const light = (rest.k === undefined || rest.k === 'b' || rest.k === 'blg' || rest.k === 'sm') && rest.w === undefined;
  return (
    <T {...rest}>
      {mathsRuns(text).map((run, i) =>
        run.maths ? (
          <T key={i} {...inner} color={mathsColor ?? rest.color} style={mathsStyle(light && !run.bold)}>
            {run.text}
          </T>
        ) : run.bold ? (
          <T key={i} {...inner} w={boldWeight}>
            {run.text}
          </T>
        ) : (
          run.text
        ),
      )}
    </T>
  );
}

/** A white round 44 px button on its lip. */
export function RoundBtn({ icon, art, label, onPress, on }: { icon?: string; art?: ArtName; label: string; onPress: () => void; on?: boolean }) {
  const p = kp();
  const s = soft();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={on === undefined ? undefined : { selected: on }}
      hitSlop={4}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={{ marginBottom: 3 }}
    >
      {({ pressed }) => (
        <View style={[{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: p.card }, pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 3px 0 0 ${s.lip}` }]}>
          {art ? <ArtIcon name={art} size={28} /> : <Icon name={icon ?? 'close'} size={24} color={s.ink} />}
        </View>
      )}
    </Pressable>
  );
}

export type StepState = 'done' | 'now' | 'ok' | 'no' | 'off';
/** More parts than this are too thin to count, so they become one bar. */
const MAX_PARTS = 24;

/** One segment for each step or question. */
export function StepBar({ items, label }: { items: StepState[]; label: string }) {
  const s = soft();
  const colour = { done: '#7c4dff', now: '#7c4dff', ok: '#22c55e', no: '#ff4d6d', off: isDark() ? s.track : '#dcd5fb' };
  if (items.length > MAX_PARTS) {
    const past = items.filter((i) => i !== 'off').length;
    return <Bar tone="violet" value={(past / items.length) * 100} track={colour.off} accessibilityLabel={label} style={{ flex: 1 }} />;
  }
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={{ flex: 1, flexDirection: 'row', gap: items.length > 12 ? 3 : 5 }}>
      {items.map((item, i) => (
        <View key={i} style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: colour[item] }} />
      ))}
    </View>
  );
}

/** The row at the top of a lesson or quiz: a way out, where you are, and one thing on the right. */
export const TopRow = ({ children }: { children: ReactNode }) => (
  <Row gap={12} style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 11 }}>
    {children}
  </Row>
);

/** A page's title between its way out and an empty space of the same width, so the words stay in the middle. */
export const TitleRow = ({ title, onBack, icon = 'arrow_back', label = 'Back' }: { title: string; onBack: () => void; icon?: string; label?: string }) => (
  <TopRow>
    <RoundBtn icon={icon} label={label} onPress={onBack} />
    <T k="h3" size={20} lh={26} w="900" center accessibilityRole="header" style={{ flex: 1 }}>
      {title}
    </T>
    <View style={{ width: 44 }} />
  </TopRow>
);

/** A round filter on a lilac page: white, or violet when it is the one chosen. */
export function SoftChip({ label, on, art, onPress }: { label: string; on: boolean; art?: ImageSource | number; onPress: () => void }) {
  const p = kp();
  const lip = on ? '#5a2fd6' : soft().lip;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={{ marginBottom: 3 }}
    >
      {({ pressed }) => (
        <View style={[{ height: 44, paddingLeft: art ? 8 : 14, paddingRight: 14, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: on ? '#7c4dff' : p.card }, pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 3px 0 0 ${lip}` }]}>
          {art ? <Image source={art} contentFit="contain" style={{ width: 26, height: 26 }} accessible={false} /> : null}
          <T w="900" size={14} lh={18} color={on ? '#ffffff' : p.text} numberOfLines={1}>
            {label}
          </T>
        </View>
      )}
    </Pressable>
  );
}

/** A white card with no outline, on a lilac lip. `head` gives it a coloured top. */
export function SoftCard({ children, head, headStyle, big, style }: { children?: ReactNode; head?: ReactNode; headStyle?: StyleProp<ViewStyle>; big?: boolean; style?: StyleProp<ViewStyle> }) {
  const s = soft();
  const lip = big ? 5 : 4;
  return (
    <View style={[{ borderRadius: big ? 24 : 20, backgroundColor: kp().card, overflow: 'hidden', marginBottom: lip, boxShadow: `0 ${lip}px 0 0 ${big ? s.bigLip : s.lip}` }, head ? null : { padding: 16 }, style]}>
      {head ? <View style={[{ backgroundColor: '#7c4dff' }, headStyle]}>{head}</View> : null}
      {children}
    </View>
  );
}

/** The small capitals above a title. */
export const Eyebrow = ({ children, color }: { children: string; color?: string }) => (
  <T k="tag" w="900" color={color ?? soft().ink} style={{ letterSpacing: 1.2 }}>
    {children}
  </T>
);

/** A gold card with a lightbulb: the one thing to remember. */
export function TipCard({ label, text }: { label: string; text: string }) {
  const p = kp();
  return (
    <View style={{ flexDirection: 'row', gap: 12, padding: 14, borderRadius: 20, backgroundColor: isDark() ? p.goldBg : '#fff1c9', marginBottom: 4, boxShadow: `0 4px 0 0 ${isDark() ? p.line : '#efd489'}` }}>
      <ArtIcon name="ui-hint" size={40} />
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Eyebrow color={isDark() ? p.goldInk : '#4a3700'}>{label}</Eyebrow>
        <Rich text={text} lh={22} w="600" color={isDark() ? p.goldInk : '#4a3700'} />
      </View>
    </View>
  );
}

/** Ollie saying one thing in a bubble, which can be tapped. */
export function OllieBubble({ avatar, title, body, onPress, accessibilityLabel }: { avatar: ReactNode; title: string; body: string; onPress?: () => void; accessibilityLabel?: string }) {
  const p = kp();
  const s = soft();
  return (
    <Pressable accessibilityRole={onPress ? 'button' : 'text'} accessibilityLabel={accessibilityLabel ?? `${title} ${body}`} disabled={!onPress} onPress={onPress}>
      {({ pressed }) => (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, opacity: pressed ? 0.8 : 1 }}>
          {avatar}
          <View style={{ flex: 1, minWidth: 0, minHeight: 50, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 18, borderBottomLeftRadius: 4, backgroundColor: p.card, marginBottom: 4, boxShadow: `0 4px 0 0 ${s.lip}` }}>
            <T w="900" lh={20} color={s.ink}>
              {title}
            </T>
            <Rich text={body} size={14} lh={19} w="600" color={p.sub} />
          </View>
        </View>
      )}
    </Pressable>
  );
}
