import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Path, Pattern, Rect } from 'react-native-svg';

import { images } from '@/assets';
import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Ping } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { scanModes, scanResult } from '@/data/scanner';
import { colors, shadowSm } from '@/theme';

const GLOW = 'rgba(61,90,254,0.6)';

function Bracket({ corner }: { corner: 'tl' | 'tr' | 'bl' | 'br' }) {
  const top = corner[0] === 't';
  const left = corner[1] === 'l';
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        [top ? 'top' : 'bottom']: 0,
        [left ? 'left' : 'right']: 0,
        width: 24,
        height: 24,
        borderColor: colors['primary-container'],
        borderTopWidth: top ? 3 : 0,
        borderBottomWidth: top ? 0 : 3,
        borderLeftWidth: left ? 3 : 0,
        borderRightWidth: left ? 0 : 3,
        borderTopLeftRadius: top && left ? 12 : 0,
        borderTopRightRadius: top && !left ? 12 : 0,
        borderBottomLeftRadius: !top && left ? 12 : 0,
        borderBottomRightRadius: !top && !left ? 12 : 0,
        boxShadow: `0 0 12px ${GLOW}`,
      }}
    />
  );
}

/** Horizontal scan line sweeping the capture frame. */
function Laser({ travel }: { travel: number }) {
  const y = useSharedValue(0);
  useEffect(() => {
    if (travel <= 0) return;
    y.value = withRepeat(withTiming(travel, { duration: 2400, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [travel, y]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 4, right: 4, top: 0, height: 2 }, anim]}>
      <LinearGradient
        colors={['transparent', colors['primary-container'], 'transparent']}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={{ flex: 1, borderRadius: 9999, boxShadow: '0 0 14px 4px rgba(61,90,254,0.85)' }}
      />
    </Animated.View>
  );
}

function RoundTile({ icon, label, badge }: { icon: string; label: string; badge?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} className="w-16 items-center gap-1">
      {({ pressed }) => (
        <>
          <View
            className="h-12 w-12 items-center justify-center rounded-2xl bg-surface-container"
            style={{ transform: [{ translateY: pressed ? 3 : 0 }], boxShadow: pressed ? undefined : `0 3px 0 0 ${colors['outline-variant']}` }}
          >
            <Icon name={icon} size={22} color={colors['on-surface']} />
            {badge ? (
              <View className="absolute -right-1 -top-1 h-5 w-5 items-center justify-center rounded-full bg-secondary-container" style={{ boxShadow: shadowSm }}>
                <Text variant="label-sm" weight="800" className="text-on-secondary-container" style={{ letterSpacing: 0 }}>
                  {badge}
                </Text>
              </View>
            ) : null}
          </View>
          <Text variant="label-sm" className="text-on-surface-variant">
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export default function ScannerScreen() {
  const router = useRouter();
  const [flash, setFlash] = useState(false);
  const [mode, setMode] = useState(scanModes[0].id);
  const [frameHeight, setFrameHeight] = useState(0);

  return (
    <Screen tabBar={false} headerPadding={8} header={<FlowHeader title="Scan a Question" />} bottomPad={8}>
      <View className="flex-row items-center justify-between px-space-md pb-space-sm pt-space-xs">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Flash toggle"
          onPress={() => setFlash((f) => !f)}
          className="h-11 w-11 items-center justify-center rounded-full"
          style={{ backgroundColor: 'rgba(232,229,255,0.9)', boxShadow: shadowSm }}
        >
          <Icon name={flash ? 'flash_on' : 'flash_off'} size={20} color={colors['on-surface']} />
        </Pressable>
        <View className="flex-row items-center gap-space-xs rounded-full px-space-md py-1.5" style={{ backgroundColor: 'rgba(255,255,255,0.9)', boxShadow: shadowSm }}>
          <Icon name="bolt" size={16} color={colors.secondary} />
          <Text variant="label-sm" weight="800" className="tracking-tight">
            On-Device OCR Active
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Scanner tips and help"
          className="h-11 w-11 items-center justify-center rounded-full"
          style={{ backgroundColor: 'rgba(232,229,255,0.9)', boxShadow: shadowSm }}
        >
          <Icon name="help_outline" size={20} color={colors['on-surface']} />
        </Pressable>
      </View>

      {/* Viewfinder */}
      <View
        className="mx-space-md items-center justify-center overflow-hidden rounded-2xl bg-inverse-surface"
        style={{ aspectRatio: 4 / 5, boxShadow: '0 10px 15px rgba(0,0,0,0.1)' }}
      >
        <Image source={images.scannerBg} contentFit="cover" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.85 }} />
        <LinearGradient
          colors={['rgba(46,46,70,0.4)', 'transparent', 'rgba(46,46,70,0.6)']}
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        />
        <Svg pointerEvents="none" width="100%" height="100%" style={{ position: 'absolute', top: 0, left: 0 }}>
          <Defs>
            <Pattern id="grid" width={24} height={24} patternUnits="userSpaceOnUse">
              <Path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={1} />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#grid)" />
        </Svg>

        <View
          pointerEvents="none"
          onLayout={(e: LayoutChangeEvent) => setFrameHeight(e.nativeEvent.layout.height)}
          style={{ width: '86%', height: '68%', justifyContent: 'center' }}
        >
          <Bracket corner="tl" />
          <Bracket corner="tr" />
          <Bracket corner="bl" />
          <Bracket corner="br" />
          <Laser travel={frameHeight} />
          <View className="w-full rounded-xl p-space-md" style={{ backgroundColor: 'rgba(255,255,255,0.9)', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
            <View className="mb-space-xs flex-row items-center justify-between">
              <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-primary">
                Exam Stem Identified
              </Text>
              <View className="h-2 w-2 items-center justify-center">
                <Ping color="rgba(253,199,58,0.75)" style={{ position: 'absolute', width: 8, height: 8, borderRadius: 9999 }} />
                <View className="h-2 w-2 rounded-full bg-secondary" />
              </View>
            </View>
            <Text variant="body-md" weight="600" style={{ lineHeight: 21 }}>
              <Text variant="body-md" weight="700" className="text-on-surface-variant">
                {scanResult.source}
              </Text>{' '}
              {scanResult.before}
              <Text variant="body-md" weight="700" className="text-primary" style={{ backgroundColor: colors['surface-variant'] }}>
                {` ${scanResult.formula} `}
              </Text>{' '}
              {scanResult.after}
            </Text>
          </View>
        </View>

        <View pointerEvents="none" className="absolute bottom-4 left-4 right-4 items-center">
          <View className="flex-row items-center gap-space-xs rounded-full px-space-md py-space-xs" style={{ backgroundColor: 'rgba(46,46,70,0.9)', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
            <View className="h-4 w-4 items-center justify-center rounded-full bg-primary-container">
              <Icon name="check" size={12} color={colors['on-primary']} />
            </View>
            <Text variant="label-sm" weight="700" className="tracking-tight text-inverse-on-surface">
              {scanResult.topic}
            </Text>
          </View>
        </View>
      </View>

      {/* Modes */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4, gap: 4 }}>
        {scanModes.map((m) => {
          const active = mode === m.id;
          return (
            <Pressable
              key={m.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setMode(m.id)}
              className="h-9 flex-row items-center gap-1.5 rounded-full px-space-md"
              style={{ backgroundColor: active ? colors.primary : colors['surface-container-high'], boxShadow: active ? shadowSm : undefined }}
            >
              <Icon name={m.icon} size={16} color={active ? colors['on-primary'] : colors['on-surface-variant']} />
              <Text variant="label-md" weight={active ? '800' : '700'} style={{ color: active ? colors['on-primary'] : colors['on-surface-variant'] }}>
                {m.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Controls */}
      <View className="flex-row items-center justify-between px-space-md py-space-sm">
        <RoundTile icon="photo_library" label="Upload" />
        <Pressable accessibilityRole="button" accessibilityLabel="Capture question">
          {({ pressed }) => (
            <View
              className="h-20 w-20 items-center justify-center rounded-full bg-primary-container p-1"
              style={{ transform: [{ translateY: pressed ? 4 : 0 }], boxShadow: pressed ? `0 2px 0 0 ${colors.primary}` : `0 6px 0 0 ${colors.primary}` }}
            >
              <View className="h-full w-full items-center justify-center rounded-full bg-surface-container-lowest">
                <View className="h-12 w-12 items-center justify-center rounded-full bg-primary">
                  <Icon name="document_scanner" size={26} color={colors['on-primary']} />
                </View>
              </View>
            </View>
          )}
        </Pressable>
        <RoundTile icon="history_edu" label="History" badge="3" />
      </View>

      {/* Result sheet */}
      <View className="mx-space-md mb-space-md gap-space-sm overflow-hidden rounded-2xl bg-surface-container-lowest p-space-md" style={{ boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
        <View className="mb-1 h-1 w-10 self-center rounded-full bg-outline-variant" />
        <View className="flex-row items-center justify-between rounded-xl bg-surface-container-low px-space-md py-space-xs">
          <View className="min-w-0 flex-1 flex-row items-center gap-space-xs">
            <Icon name="functions" size={20} color={colors.primary} />
            <View className="min-w-0 flex-1">
              <Text variant="label-sm" className="uppercase tracking-wider text-on-surface-variant">
                Formula Recognized
              </Text>
              <Text variant="headline-sm" weight="800" numberOfLines={1}>
                {scanResult.formula}
              </Text>
            </View>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Edit detected math" className="h-8 w-8 items-center justify-center rounded-lg bg-surface-container-highest">
            <Icon name="edit" size={16} color={colors['on-surface']} />
          </Pressable>
        </View>
        <View className="flex-row items-center gap-space-xs rounded-lg bg-surface-container px-space-sm py-1">
          <Icon name="psychology" size={18} color={colors.tertiary} />
          <Text variant="label-md" weight="700" className="flex-1 text-tertiary">
            {scanResult.method}
          </Text>
        </View>
        <TactileButton
          label={`Solve with AI Tutor (+${scanResult.xp} XP)`}
          radius={12}
          labelWeight="800"
          leadingIcon="auto_awesome"
          trailingIcon="arrow_forward"
          onPress={() => router.push('/tutor')}
        />
        <Pressable accessibilityRole="button" className="h-11 flex-row items-center justify-center gap-1.5 rounded-xl bg-surface-container-high">
          <Icon name="cached" size={18} color={colors.primary} />
          <Text variant="label-md" weight="700" className="text-primary">
            Generate Similar Practice Questions
          </Text>
        </Pressable>
      </View>
    </Screen>
  );
}
