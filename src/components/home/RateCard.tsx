import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import { useRatingStore } from '@/store/rating';

import { Pop } from './HomeFx';
import { hp } from './palette';

/**
 * "Enjoying BoshPlus?" on Home, after a good day (src/lib/rating.ts decides when). Each star opens the rating sheet with that
 * star picked; the cross closes it for a month.
 */
export function RateCard({ name }: { name: string }) {
  const router = useRouter();
  const t = useT();
  const p = hp();
  const open = (stars: number) => router.push({ pathname: '/rate-app', params: { stars: String(stars) } } as never);
  return (
    <View accessibilityLabel={t('rate.card.a11y')} style={{ borderRadius: 24, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, boxShadow: `0 4px 0 0 ${p.line}`, paddingTop: 14, paddingRight: 8, paddingBottom: 16, paddingLeft: 16, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 52, height: 52, borderRadius: 999, backgroundColor: p.tertBg, overflow: 'hidden' }}>
          <Image source={images.tutorAvatar} contentFit="cover" style={{ width: '100%', height: '100%' }} accessibilityIgnoresInvertColors />
        </View>
        <View style={{ minWidth: 0, flex: 1, gap: 2 }}>
          <Text variant="headline-sm" weight="800" accessibilityRole="header" style={{ fontSize: 18, lineHeight: 24, color: p.text }}>
            {t('rate.card.title', { name })}
          </Text>
          <Text variant="label-md" weight="700" style={{ fontSize: 13, lineHeight: 18, color: p.sub }}>
            {t('rate.card.sub')}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('rate.notNow')}
          onPress={() => {
            haptic.select();
            useRatingStore.getState().dismiss(dayKey());
          }}
          style={{ alignSelf: 'flex-start', width: 44, height: 44, marginTop: -6, borderRadius: 999, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="close" size={22} color={p.sub} />
        </Pressable>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('rate.group')} style={{ flexDirection: 'row', gap: 8, paddingRight: 8 }}>
        {[1, 2, 3, 4, 5].map((n, i) => (
          <Pop key={n} delay={150 + i * 70} style={{ flex: 1 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={n === 1 ? t('rate.star1') : t('rate.stars', { n })} onPressIn={() => haptic.tap()} onPress={() => open(n)}>
              {({ pressed }) => (
                <View style={{ height: 52, borderRadius: 14, backgroundColor: p.tile, borderWidth: 1.5, borderColor: p.line, boxShadow: pressed ? 'none' : `0 3px 0 0 ${p.line}`, transform: [{ translateY: pressed ? 3 : 0 }], alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="star" size={30} color={p.starOff} />
                </View>
              )}
            </Pressable>
          </Pop>
        ))}
      </View>
    </View>
  );
}
