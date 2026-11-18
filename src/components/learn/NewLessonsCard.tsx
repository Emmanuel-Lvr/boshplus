import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { K, KCard, Ms, T, kp } from '@/components/kit';
import { useT } from '@/i18n';

/**
 * Tells the student that lessons the owner approved have arrived in the unit on screen (src/lessons/downloads.ts). Closing
 * it marks them as seen; their NEW tags on the path go with it.
 */
export function NewLessonsCard({ titles, saved, onClose }: { titles: string[]; saved: boolean; onClose: () => void }) {
  const t = useT();
  const p = kp();
  if (titles.length === 0) return null;
  const heading = titles.length === 1 ? t('dl.newTitleOne') : t('dl.newTitle', { n: titles.length });
  const list = titles.slice(0, 3).join(', ');
  return (
    <KCard flat borderColor={K.gold} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }} accessibilityLabel={`${heading}. ${list}`}>
      <Image source={images.tutorAvatar} contentFit="cover" style={{ width: 48, height: 48, borderRadius: 24 }} accessible={false} accessibilityIgnoresInvertColors />
      <View style={{ flex: 1, gap: 2 }}>
        <T k="lbl" w="900">
          {heading}
        </T>
        <T k="sm" color={p.sub} numberOfLines={2}>
          {saved ? t('dl.newSaved', { titles: list }) : t('dl.newNotSaved', { titles: list })}
        </T>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('dl.dismiss')} onPress={onClose} hitSlop={6} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Ms name="close" color={p.mute} />
      </Pressable>
    </KCard>
  );
}
