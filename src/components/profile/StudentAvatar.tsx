import { Image } from 'expo-image';
import { View } from 'react-native';

import { avatarImage } from '@/avatars';
import { colors } from '@/theme';

/** The student's chosen profile picture as a circle (Professor Ollie until they choose one). */
export function StudentAvatar({ id, size = 48, ring = false }: { id: string | null | undefined; size?: number; ring?: boolean }) {
  return (
    <View
      className="overflow-hidden rounded-full bg-primary-fixed"
      style={{ width: size, height: size, borderWidth: ring ? 3 : 0, borderColor: colors.primary }}
    >
      <Image source={avatarImage(id)} contentFit="cover" style={{ width: '100%', height: '100%' }} accessibilityIgnoresInvertColors />
    </View>
  );
}
