import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { images } from '@/assets';
import { IntroHeader, IntroShell, IntroTitle } from '@/components/onboarding/IntroShell';
import { Icon } from '@/components/ui/Icon';
import { Bounce, Ping, PopIn } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { colors, game } from '@/theme';

/** The little path is drawn for a 326px-wide stage, and shrinks on a narrower phone. */
const STAGE_W = 326;
const STAGE_H = 360;

const Done = ({ left, top }: { left: number; top: number }) => (
  <View className="absolute h-14 w-14 items-center justify-center rounded-full" style={{ left, top, backgroundColor: game.mint, boxShadow: `0 5px 0 0 ${game['mint-edge']}` }}>
    <Icon name="check" size={28} color="#ffffff" />
  </View>
);

/** Intro 2 of 4: the quest path, with one stage the student can tap to see what finishing a lesson feels like. */
export default function IntroPathScreen() {
  const router = useRouter();
  const t = useT();
  const { width } = useWindowDimensions();
  const [started, setStarted] = useState(false);
  const scale = Math.min(1, (width - 64) / STAGE_W);

  const tap = () => {
    haptic.success();
    setStarted((s) => !s);
  };

  const art = (
    <View className="w-full rounded-3xl bg-surface-container-lowest p-space-md" style={{ boxShadow: `0 4px 0 0 ${colors['surface-container-highest']}` }}>
      <View className="flex-row items-center justify-between">
        <View className="min-w-0 flex-1 flex-row items-center gap-space-sm">
          <View className="h-8 w-8 items-center justify-center rounded-[10px] bg-primary-fixed">
            <Icon name="calculate" size={18} color={colors['primary-container']} />
          </View>
          <View className="min-w-0 shrink">
            <Text variant="label-sm" numberOfLines={1} className="text-on-surface-variant">
              {t('intro.pathUnit')}
            </Text>
            <Text variant="label-lg" weight="900" numberOfLines={1}>
              {t('intro.pathUnitTitle')}
            </Text>
          </View>
        </View>
        <View className="flex-row items-center gap-1 rounded-full px-2.5 py-[5px]" style={{ backgroundColor: game.yellow }}>
          <Icon name="bolt" size={14} color={game.ink} />
          <Text variant="label-sm" weight="900" style={{ color: game.ink }}>
            {`${started ? 30 : 20} XP`}
          </Text>
        </View>
      </View>

      <View style={{ height: STAGE_H * scale, marginTop: 8 }}>
        <View style={{ width: STAGE_W, height: STAGE_H, alignSelf: 'center', transform: [{ scale }], transformOrigin: 'top' }}>
          <Svg width={STAGE_W} height={STAGE_H} style={{ position: 'absolute', left: 0, top: 0 }}>
            <Path
              d="M 120 34 C 190 60, 210 80, 196 104 C 180 130, 90 140, 104 176 C 118 212, 210 214, 206 248 C 202 282, 128 292, 132 326"
              fill="none"
              stroke={colors['surface-container-highest']}
              strokeWidth={6}
              strokeLinecap="round"
              strokeDasharray="0.1 14"
            />
          </Svg>

          <Done left={92} top={6} />
          <Text maxFontSizeMultiplier={1} variant="label-md" weight="800" className="absolute text-on-surface-variant" style={{ left: 158, top: 24 }}>
            {t('intro.pathDone1')}
          </Text>
          <Done left={168} top={76} />
          <Text maxFontSizeMultiplier={1} variant="label-md" weight="800" className="absolute text-on-surface-variant" style={{ left: 232, top: 86, width: 90 }}>
            {t('intro.pathDone2')}
          </Text>

          <View className="absolute" style={{ left: 66, top: 140, width: 76, height: 76 }}>
            {started ? null : <Ping color={`${colors['primary-container']}55`} style={{ position: 'absolute', top: -4, left: -4, right: -4, bottom: -4, borderRadius: 9999 }} />}
            <Pressable accessibilityRole="button" accessibilityLabel={t('intro.pathStart')} accessibilityState={{ checked: started }} onPress={tap}>
              {({ pressed }) => (
                <View
                  className="h-[76px] w-[76px] items-center justify-center rounded-full"
                  style={{
                    backgroundColor: started ? game.mint : colors['primary-container'],
                    transform: [{ translateY: pressed ? 6 : 0 }],
                    boxShadow: pressed ? undefined : `0 6px 0 0 ${started ? game['mint-edge'] : game['blue-edge']}`,
                  }}
                >
                  <Icon name={started ? 'check' : 'star'} size={34} color="#ffffff" />
                </View>
              )}
            </Pressable>
            {/* Centred a little left of the node, so the bubble clears the finished stage up to its right. */}
            <View pointerEvents="none" className="absolute items-center" style={{ top: -40, left: -76, right: -52 }}>
              {started ? (
                <PopIn key="xp">
                  <View className="flex-row items-center gap-1 rounded-full px-3 py-1.5" style={{ backgroundColor: game.yellow, boxShadow: `0 3px 0 0 ${game['yellow-edge']}` }}>
                    <Icon name="bolt" size={14} color={game.ink} />
                    <Text maxFontSizeMultiplier={1} variant="label-md" weight="900" style={{ color: game.ink }}>
                      +10 XP
                    </Text>
                  </View>
                </PopIn>
              ) : (
                <Bounce>
                  <View className="rounded-[10px] bg-surface-container-lowest px-3 py-1.5" style={{ borderWidth: 2, borderColor: colors['primary-fixed'] }}>
                    <Text maxFontSizeMultiplier={1} variant="label-md" weight="900" numberOfLines={1} className="text-primary" style={{ fontSize: 12, lineHeight: 14, letterSpacing: 0.6 }}>
                      {t('intro.pathTap')}
                    </Text>
                  </View>
                </Bounce>
              )}
            </View>
          </View>
          <View className="absolute" style={{ left: 156, top: 156, width: 168 }}>
            <Text maxFontSizeMultiplier={1} variant="label-sm" className="text-primary">
              {started ? t('intro.pathDone') : t('intro.pathUpNext')}
            </Text>
            <Text maxFontSizeMultiplier={1} variant="label-lg" weight="900" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ fontSize: 15, lineHeight: 20 }}>
              {t('intro.pathNext')}
            </Text>
            <Text maxFontSizeMultiplier={1} variant="body-sm" numberOfLines={1} className="text-on-surface-variant">
              {t('intro.pathNextMeta')}
            </Text>
          </View>

          <View className="absolute h-14 w-14 items-center justify-center rounded-full" style={{ left: 178, top: 222, backgroundColor: game.line, boxShadow: `0 5px 0 0 ${colors['outline-variant']}`, opacity: 0.9 }}>
            <Icon name="lock" size={24} color={colors.outline} />
          </View>
          <Text maxFontSizeMultiplier={1} variant="label-md" weight="800" className="absolute text-right text-outline" style={{ left: 64, top: 240, width: 104 }}>
            {t('intro.pathLocked')}
          </Text>

          <View className="absolute h-16 w-16 items-center justify-center rounded-[20px] bg-tertiary-fixed" style={{ left: 100, top: 296, boxShadow: `0 5px 0 0 ${colors['tertiary-fixed-dim']}`, transform: [{ rotate: '45deg' }] }}>
            <View style={{ transform: [{ rotate: '-45deg' }] }}>
              <Icon name="swords" size={26} color={colors.tertiary} />
            </View>
          </View>
          <Text maxFontSizeMultiplier={1} variant="label-sm" weight="900" numberOfLines={1} className="absolute text-right text-tertiary" style={{ left: 0, top: 320, width: 84 }}>
            {t('intro.boss')}
          </Text>

          <Image source={images.reading} contentFit="contain" style={{ position: 'absolute', right: -30, bottom: -34, width: 132, height: 132 }} accessibilityLabel={t('intro.pathArt')} />
        </View>
      </View>
    </View>
  );

  return (
    <IntroShell
      header={<IntroHeader step={2} onBack={() => router.back()} onSkip={() => router.push('/(auth)/journey')} />}
      art={art}
      title={<IntroTitle title={t('intro.pathTitle')} />}
      body={t('intro.pathBody')}
      cta={t('intro.continue')}
      onCta={() => router.push('/(auth)/intro-tutor')}
    />
  );
}
