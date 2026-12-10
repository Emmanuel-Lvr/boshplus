import { Image } from 'expo-image';
import { View } from 'react-native';

import { getSubject } from '@/academic/subjects';
import { subjectArt } from '@/academic/subject-art';
import { ICON_ART } from '@/components/ui/ArtIcon';
import { Icon } from '@/components/ui/Icon';
import { colors, subjects as subjectColors } from '@/theme';

const tint = (key: string | undefined) => (key && (subjectColors as Record<string, { color: string }>)[key]?.color) || colors.primary;

/**
 * A subject's illustrated picture in a rounded tile, the same pictures as Learn and Papers. A subject without a picture
 * (or no subject: "All my subjects", a chat about anything) shows its icon instead.
 */
export function SubjectMark({ subjectId, size = 40, fallback = 'apps', tile = 'bg-surface-container' }: { subjectId?: string | null; size?: number; fallback?: string; tile?: string }) {
  const art = subjectId ? subjectArt(subjectId) : undefined;
  const s = subjectId ? getSubject(subjectId) : undefined;
  return (
    <View className={`items-center justify-center overflow-hidden rounded-xl ${art ? '' : tile}`} style={{ width: size, height: size }}>
      {art ? (
        <Image source={art} contentFit="contain" style={{ width: size, height: size }} accessibilityIgnoresInvertColors />
      ) : (
        <Icon name={s?.icon ?? fallback} size={Math.round(size * 0.55)} color={tint(s?.key)} />
      )}
    </View>
  );
}

/** A subject's picture with no tile; "All my subjects" (no subject) is the general-topic picture. */
export function SubjectPic({ subjectId, size = 36 }: { subjectId?: string | null; size?: number }) {
  const art = subjectId ? subjectArt(subjectId) : undefined;
  return <Image source={art ?? ICON_ART['topic-general']} contentFit="contain" style={{ width: size, height: size }} accessibilityIgnoresInvertColors accessible={false} />;
}
