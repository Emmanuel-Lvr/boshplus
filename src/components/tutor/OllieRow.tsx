import { Image } from 'expo-image';
import { View } from 'react-native';

import { images } from '@/assets';
import { Pulse } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';

import { quiet } from './quiet';

/** Three violet dots, the first pulsing: "working on it". */
export function Dots() {
  const q = quiet();
  return (
    <View className="flex-row gap-[3px]" accessibilityElementsHidden>
      <Pulse>
        <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: q.accent }} />
      </Pulse>
      <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: q.accent, opacity: 0.5 }} />
      <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: q.accent, opacity: 0.25 }} />
    </View>
  );
}

/** Ollie's name above each of his answers (and what he is doing while he writes one). */
export function OllieRow({ status }: { status?: string }) {
  const q = quiet();
  return (
    <View className="flex-row items-center gap-2" accessibilityElementsHidden={!status}>
      <View className="h-[26px] w-[26px] overflow-hidden rounded-full" style={{ backgroundColor: q.bubble }}>
        <Image source={images.tutorAvatar} contentFit="cover" contentPosition="top" style={{ width: '100%', height: '100%' }} accessibilityIgnoresInvertColors />
      </View>
      <Text variant="label-md" weight="800" style={{ color: q.text }}>
        Ollie
      </Text>
      {status ? (
        <>
          <Text variant="label-md" style={{ color: q.sub }} numberOfLines={1} className="min-w-0 shrink">
            {`· ${status}`}
          </Text>
          <Dots />
        </>
      ) : null}
    </View>
  );
}

