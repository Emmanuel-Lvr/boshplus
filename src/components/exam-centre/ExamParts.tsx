import { Image, type ImageSource } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';

import { getSubject } from '@/academic/subjects';
import { subjectArt } from '@/academic/subject-art';
import { images } from '@/assets';
import { artForSubjectName } from '@/components/hnd/HndUi';
import { Col, Foot, K, Ms, Rise, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Eyebrow, SoftCard } from '@/components/kit/SoftParts';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { Icon } from '@/components/ui/Icon';
import { PopIn } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { isDark } from '@/theme';

/** The parts the exam screens share (canvas "BoshPlus Exams redesign"): the big card, tags, subject pictures and grouped rows. */

/** What a lilac page passes to `Screen`. */
export const softPage = () => ({ background: soft().page, footerBackground: soft().page, footerShadow: 'none' });

/** The footer of a lilac page. */
export const SoftFoot = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <Foot style={[{ backgroundColor: soft().page, borderTopColor: soft().lip }, style]}>{children}</Foot>;

export type TagTone = 'white' | 'lilac' | 'gold' | 'mint' | 'amber' | 'rose' | 'sky';

function tagLook(tone: TagTone): [string, string] {
  const p = kp();
  const dark = isDark();
  switch (tone) {
    // On the violet card, so the same in both themes.
    case 'white':
      return ['#ffffff', '#191930'];
    case 'gold':
      return ['#FFC93C', '#4a3700'];
    case 'mint':
      return dark ? [p.mintBg, p.mintInk] : ['#dcf7e6', '#0c5f2c'];
    case 'amber':
      return dark ? [p.goldBg, p.goldInk] : ['#fff1c9', '#5c4400'];
    case 'rose':
      return dark ? [p.roseBg, p.roseInk] : ['#ffe4e9', '#8f0f2d'];
    case 'sky':
      return dark ? [p.cyanBg, p.cyanInk] : ['#dcf0ff', '#0b4a7a'];
    default:
      return [soft().track, soft().ink];
  }
}

/** A text field on a lilac page: white on its lip, with no outline. */
export const softField = () => ({ height: 50, borderWidth: 0, marginBottom: 3, boxShadow: `0 3px 0 0 ${soft().lip}` });

/** Chips in a row that scrolls to the edges of the screen. */
export const Chips = ({ children }: { children: ReactNode }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
    {children}
  </ScrollView>
);

/** A small fact in a pill, with a picture when it has one. */
export function Tag({ label, art, tone = 'lilac', small, style, accessibilityLabel }: { label: string; art?: ArtName; tone?: TagTone; small?: boolean; style?: StyleProp<ViewStyle>; accessibilityLabel?: string }) {
  const [bg, fg] = tagLook(tone);
  return (
    <View accessible={!!accessibilityLabel || undefined} accessibilityLabel={accessibilityLabel} style={[{ minHeight: small ? 24 : 30, paddingLeft: art ? 5 : small ? 9 : 11, paddingRight: small ? 9 : 11, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', flexShrink: 1, backgroundColor: bg }, style]}>
      {art ? <ArtIcon name={art} size={small ? 17 : 21} /> : null}
      <T w="900" size={small ? 12 : 13} lh={small ? 16 : 18} color={fg} numberOfLines={1} style={{ flexShrink: 1, fontVariant: ['tabular-nums'] }}>
        {label}
      </T>
    </View>
  );
}

/** "Paper 2" stays together when a title wraps. */
export const keepNumber = (title: string) => title.replace(/ (\d+)$/, '\u00a0$1');

/** A subject's own picture, or its icon on a lilac tile when it has none. */
export function SubjectPic({ subjectId, name, size }: { subjectId?: string | null; name?: string | null; size: number }) {
  const s = soft();
  const art = (subjectId ? subjectArt(subjectId) : undefined) ?? artForSubjectName(name);
  if (art) return <Image source={art} contentFit="contain" style={{ width: size, height: size }} accessible={false} accessibilityIgnoresInvertColors />;
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: s.track, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={(subjectId ? getSubject(subjectId)?.icon : undefined) ?? 'description'} size={size * 0.55} color={s.ink} />
    </View>
  );
}

/** The one big card at the top of a page: where you are, Ollie, and (below) the button. Violet, or green when something is ready. */
export function ExamHero({ tag, title, sub, image, size = 104, green, children }: { tag: string; title: string; sub?: string; image: ImageSource | number; size?: number; green?: boolean; children?: ReactNode }) {
  return (
    <Rise>
      <View style={{ padding: 16, borderRadius: 24, backgroundColor: green ? '#11803c' : K.violet, marginBottom: 5, boxShadow: `0 5px 0 0 ${green ? '#0a5c2a' : K.violetEdge}` }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          <Col gap={4} f1 style={{ alignSelf: 'flex-start', paddingBottom: 12 }}>
            <Eyebrow color="#ffffff">{tag}</Eyebrow>
            <T size={23} lh={28} w="900" color="#ffffff" accessibilityRole="header">
              {title}
            </T>
            {sub ? (
              <T lh={21} w="700" color="#ffffff">
                {sub}
              </T>
            ) : null}
          </Col>
          <PopIn delay={120} style={{ marginTop: -4, marginRight: -4 }}>
            <Image source={image} contentFit="contain" style={{ width: size, height: size }} accessible={false} accessibilityIgnoresInvertColors />
          </PopIn>
        </View>
        {children}
      </View>
    </Rise>
  );
}

/** A heading above a card, with a link on the right when there is more to see. */
export function PartHead({ title, link, linkLabel, onLink }: { title: string; link?: string; linkLabel?: string; onLink?: () => void }) {
  const s = soft();
  return (
    <Row gap={8} style={{ minHeight: 28, paddingHorizontal: 2 }}>
      <T k="h3" size={18} lh={24} w="900" accessibilityRole="header" style={{ flex: 1 }}>
        {title}
      </T>
      {link && onLink ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={linkLabel ?? link}
          hitSlop={10}
          onPress={() => {
            haptic.tap();
            onLink();
          }}
        >
          {({ pressed }) => (
            <T w="900" lh={24} color={s.ink} style={{ opacity: pressed ? 0.6 : 1 }}>
              {link}
            </T>
          )}
        </Pressable>
      ) : null}
    </Row>
  );
}

/** A white card that holds rows. */
export const RowCard = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <SoftCard style={[{ paddingVertical: 4, paddingHorizontal: 14 }, style]}>{children}</SoftCard>;

/** One row of a card: a picture, two lines, and an arrow or whatever `end` is (kept beside the row, so it can be pressed on its own). */
export function SoftRow({ pic, title, sub, subColor, end, first, onPress, onLongPress, accessibilityLabel, children }: { pic: ReactNode; title: string; sub?: string; subColor?: string; end?: ReactNode; first?: boolean; onPress: () => void; onLongPress?: () => void; accessibilityLabel?: string; children?: ReactNode }) {
  const p = kp();
  const s = soft();
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderTopColor: s.line }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel ?? [title, sub].filter(Boolean).join('. ')}
          onPress={() => {
            haptic.tap();
            onPress();
          }}
          onLongPress={onLongPress}
          style={{ flex: 1, minWidth: 0 }}
        >
          {({ pressed }) => (
            <View style={{ minHeight: 62, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.6 : 1 }}>
              {pic}
              <Col f1>
                <T size={16} lh={21} w="900" numberOfLines={2}>
                  {title}
                </T>
                {sub ? (
                  <T size={14} lh={19} w="600" color={subColor ?? p.sub} numberOfLines={2}>
                    {sub}
                  </T>
                ) : null}
              </Col>
              {end === undefined ? <Ms name="chevron_right" size={24} color={s.ink} /> : null}
            </View>
          )}
        </Pressable>
        {end}
      </View>
      {children}
    </View>
  );
}

/** A quiet line with a picture: something worth knowing, not a warning. */
export function QuietLine({ art, children }: { art: ArtName; children: string }) {
  return (
    <Row gap={10} style={{ paddingHorizontal: 2 }}>
      <ArtIcon name={art} size={28} />
      <T size={14} lh={20} w="700" color={kp().sub} style={{ flex: 1 }}>
        {children}
      </T>
    </Row>
  );
}

/** Small words that can be pressed under a page's button (report a problem, cancel). */
export function QuietLink({ label, color, onPress }: { label: string; color?: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
    >
      {({ pressed }) => (
        <View style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 }}>
          <T size={15} lh={20} w="800" color={color ?? kp().sub}>
            {label}
          </T>
        </View>
      )}
    </Pressable>
  );
}

/** Hands a question to the tutor, with its answer. */
export function AskOllie({ onPress }: { onPress: () => void }) {
  const t = useT();
  const s = soft();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('mistakes.explain')}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
    >
      {({ pressed }) => (
        <View style={{ minHeight: 46, borderRadius: 14, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: s.wash, opacity: pressed ? 0.75 : 1 }}>
          <Image source={images.tutorAvatar} contentFit="cover" style={{ width: 28, height: 28, borderRadius: 14 }} accessible={false} accessibilityIgnoresInvertColors />
          <T w="900" lh={20} color={s.ink}>
            {t('mistakes.explain')}
          </T>
        </View>
      )}
    </Pressable>
  );
}

/** Nothing to list, or nothing to reach: Ollie, one line, and a way on. */
export function SoftState({ image, title, body, children }: { image: ImageSource | number; title: string; body?: string; children?: ReactNode }) {
  return (
    <SoftCard style={{ alignItems: 'center', gap: 10, paddingVertical: 20 }}>
      <Image source={image} contentFit="contain" style={{ width: 112, height: 112 }} accessible={false} accessibilityIgnoresInvertColors />
      <T size={17} lh={23} w="900" center>
        {title}
      </T>
      {body ? (
        <T size={14} lh={20} w="600" center color={kp().sub}>
          {body}
        </T>
      ) : null}
      {children ? <View style={{ alignSelf: 'stretch', marginTop: 4 }}>{children}</View> : null}
    </SoftCard>
  );
}

/** Two or three choices side by side, one of them chosen. */
export function Choices<V extends string | number>({ label, items, value, onChange, height = 50, size = 17 }: { label: string; items: { key: V; label: string; pic?: ReactNode }[]; value: V; onChange: (v: V) => void; height?: number; size?: number }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', gap: 10 }}>
      {items.map((it) => (
        <Choice key={it.key} label={it.label} pic={it.pic} on={it.key === value} height={height} size={size} onPress={() => onChange(it.key)} style={{ flex: 1, minWidth: 0 }} />
      ))}
    </View>
  );
}

export function Choice({ label, pic, on, height, size, onPress, style }: { label: string; pic?: ReactNode; on: boolean; height: number; size: number; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const p = kp();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: on, selected: on }}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={[{ marginBottom: 4 }, style]}
    >
      {({ pressed }) => (
        <View style={[{ flexGrow: 1, minHeight: height, paddingHorizontal: 6, paddingVertical: 6, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: on ? K.violet : p.card }, pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 4px 0 0 ${on ? K.violetEdge : soft().lip}` }]}>
          {pic}
          <T w="900" size={size} lh={size + 4} center color={on ? '#ffffff' : p.text} numberOfLines={3}>
            {label}
          </T>
        </View>
      )}
    </Pressable>
  );
}
