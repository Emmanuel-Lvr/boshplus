import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { subjectArt } from '@/academic/subject-art';
import { isAvatarId, avatarImage } from '@/avatars';
import { K, Ms, T, kp } from '@/components/kit';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { avatarFor, initialsOf } from '@/community/format';
import { GENERAL, PAPERS, topicLook } from '@/community/topics';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';


/**
 * The shared parts of the Community redesign (canvas "BoshPlus Community redesign", boards 1 to 12): the round header buttons,
 * the Study Square / Weekly League tabs, a student's face, the level tag, topic pills and the lilac tip row.
 */

/** A round 44 pt button with a lip, as on every board's top row. */
export function RoundBtn({ icon, label, onPress, children, flat }: { icon?: string; label: string; onPress: () => void; children?: ReactNode; flat?: boolean }) {
  const p = kp();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPressIn={() => haptic.tap()} onPress={onPress} hitSlop={4}>
      {({ pressed }) => (
        <View
          style={[
            { width: 44, height: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
            flat ? { backgroundColor: pressed ? p.halo : 'transparent' } : { borderWidth: 1.5, borderColor: p.line, backgroundColor: p.card, boxShadow: pressed ? 'none' : `0 3px 0 0 ${p.line}`, transform: [{ translateY: pressed ? 3 : 0 }] },
          ]}
        >
          {icon ? <Ms name={icon} size={22} color={flat ? p.sub : p.text} /> : null}
          {children}
        </View>
      )}
    </Pressable>
  );
}

/** The top row: a round back (or close) button, the title, and anything at the right. */
export function SquareHeader({ title, onBack, close, right, children }: { title?: string; onBack: () => void; close?: boolean; right?: ReactNode; children?: ReactNode }) {
  const t = useT();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
      <RoundBtn
        icon={close ? 'close' : 'arrow_back'}
        label={close ? t('sq.close') : t('community.back')}
        onPress={() => {
          playEvent(close ? 'sheet.close' : 'nav.back');
          onBack();
        }}
      />
      {title ? (
        <T k="h2" w="900" size={close ? 20 : 22} lh={28} accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>
          {title}
        </T>
      ) : null}
      {children}
      {right}
    </View>
  );
}

export type SquareTab = 'forum' | 'league';

/** The two tabs, Study Square and Weekly League, each with its picture. */
export function SquareTabs({ active, onChange }: { active: SquareTab; onChange: (tab: SquareTab) => void }) {
  const t = useT();
  const p = kp();
  const tabs: { key: SquareTab; label: string; art: ArtName }[] = [
    { key: 'forum', label: t('sq.square'), art: 'icon-study-square' },
    { key: 'league', label: t('community.league'), art: 'alert-league' },
  ];
  return (
    <View accessibilityRole="tablist" accessibilityLabel={t('fo.title')} style={{ flexDirection: 'row', gap: 6, padding: 5, borderRadius: 18, backgroundColor: p.halo }}>
      {tabs.map((tab) => {
        const on = tab.key === active;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={tab.label}
            onPress={() => {
              if (on) return;
              haptic.select();
              onChange(tab.key);
            }}
            style={{ flex: 1, height: 44, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: on ? p.card : 'transparent', boxShadow: on ? `0 3px 0 0 ${p.line}` : undefined }}
          >
            <ArtIcon name={tab.art} size={24} />
            <T w={on ? '900' : '800'} size={14} lh={18} color={on ? p.primary : p.sub} numberOfLines={1}>
              {tab.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A round picture of a student's initials, for a student whose avatar is not known. */
function Initials({ name, size }: { name: string; size: number }) {
  const { bg, fg } = avatarFor(name);
  return (
    <View style={{ width: size, height: size, borderRadius: 999, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      <T w="900" size={Math.round(size * 0.4)} lh={Math.round(size * 0.5)} color={fg}>
        {initialsOf(name)}
      </T>
    </View>
  );
}

/** A student's face: the avatar they chose in the app when the server sent one this build knows, else their initials. */
export function Face({ name, avatar, size, ring }: { name: string; avatar?: string | null; size: number; ring?: string }) {
  const border = ring ? { borderWidth: 3, borderColor: ring } : null;
  if (isAvatarId(avatar)) {
    return <Image source={avatarImage(avatar)} contentFit="cover" style={[{ width: size, height: size, borderRadius: 999 }, border]} accessibilityIgnoresInvertColors />;
  }
  return ring ? (
    <View style={[{ borderRadius: 999 }, border]}>
      <Initials name={name} size={size - 6} />
    </View>
  ) : (
    <Initials name={name} size={size} />
  );
}

/** "LV 7" next to a name. */
export function LevelTag({ level }: { level: number }) {
  const p = kp();
  return (
    <View style={{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, backgroundColor: p.halo }}>
      <T w="900" size={11} lh={15} color={p.primary}>{`LV ${level}`}</T>
    </View>
  );
}

/** The picture for a topic: the subject's own picture, the reply bubble for General, the papers for Past papers. */
export function TopicArt({ topic, size }: { topic: string; size: number }) {
  if (topic === GENERAL) return <ArtIcon name="topic-general" size={size} />;
  if (topic === PAPERS) return <ArtIcon name="premium-papers" size={size} />;
  const art = subjectArt(topic);
  return art ? <Image source={art} contentFit="contain" style={{ width: size, height: size }} accessibilityIgnoresInvertColors /> : <ArtIcon name="topic-general" size={size} />;
}

/** A topic as a small lilac pill with its picture ("Maths", "Chemistry"). */
export function TopicPill({ topic, big }: { topic: string; big?: boolean }) {
  const p = kp();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: big ? 4 : 3, paddingLeft: 4, paddingRight: big ? 10 : 8, borderRadius: 999, backgroundColor: p.halo, flexShrink: 1 }}>
      <TopicArt topic={topic} size={big ? 24 : 20} />
      <T w="800" size={big ? 13 : 12} lh={16} numberOfLines={1} style={{ flexShrink: 1 }}>
        {topicLook(topic).label}
      </T>
    </View>
  );
}

/** A filter chip with the topic's picture (or none for "All"). */
export function TopicChip({ topic, label, on, onPress }: { topic: string | null; label: string; on: boolean; onPress: () => void }) {
  const p = kp();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={{ height: 38, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: topic ? 6 : 14, paddingRight: topic ? 12 : 14, borderRadius: 999, borderWidth: on ? 2 : 1.5, borderColor: on ? K.blue : p.line, backgroundColor: on ? p.tint : p.card }}
    >
      {topic ? <TopicArt topic={topic} size={26} /> : null}
      <T w={on ? '900' : '800'} size={13} lh={17} color={on ? p.primary : p.text} numberOfLines={1}>
        {label}
      </T>
    </Pressable>
  );
}

/** A soft lilac row with a picture and a line of help. */
export function TipRow({ art, image, children, style }: { art?: ArtName; image?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const p = kp();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16, backgroundColor: p.halo }, style]}>
      {art ? <ArtIcon name={art} size={30} /> : null}
      {image ? <Image source={image} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors /> : null}
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

/** Small caps section label ("4 ANSWERS", "NEW REPLIES"). */
export function SectionLabel({ children }: { children: string }) {
  return (
    <T w="800" size={11} lh={14} color={kp().sub} style={{ letterSpacing: 0.8, textTransform: 'uppercase' }}>
      {children}
    </T>
  );
}

/** A white card with the soft lip (`selected`: the blue border of "you" or new replies). */
export function SquareCard({ children, style, selected, good }: { children: ReactNode; style?: StyleProp<ViewStyle>; selected?: boolean; good?: boolean }) {
  const p = kp();
  return (
    <View
      style={[
        { padding: 14, borderRadius: 20, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${selected ? '#bbc3ff' : good ? '#a7e8c6' : p.line}` },
        selected ? { borderWidth: 2, borderColor: K.blue } : good ? { borderWidth: 2, borderColor: K.mint } : null,
        style,
      ]}
    >
      {children}
    </View>
  );
}
