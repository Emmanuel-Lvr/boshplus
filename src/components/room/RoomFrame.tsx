import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Ellipse } from 'react-native-svg';

import { T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn } from '@/components/kit/SoftParts';
import { SCENE } from '@/rooms/scene';

import { roomColours } from './art';
import { useGlide } from './glide';

/** The card at the bottom, before it has been measured. */
const PANEL_GUESS = 250;
const HEADER = 56;

/**
 * The Study Room's page: a wall and a floor to the edges of the screen, the room in the middle (drawn on the design's board of
 * 390 points and fitted to the space there is), and a card at the bottom with the words and buttons. In quiet mode the card and
 * the title slide away and the room comes a little closer; a touch anywhere brings them back.
 */
export function RoomFrame({ title, art, backLabel, onBack, right, shade, quiet = false, onWake, wakeLabel, panel, children }: {
  title: string;
  art?: number;
  backLabel: string;
  onBack: () => void;
  right?: ReactNode;
  /** How dark the evening is, 0 to 1. */
  shade: number;
  quiet?: boolean;
  onWake?: () => void;
  wakeLabel?: string;
  panel: ReactNode;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const c = roomColours();
  const s = soft();
  const p = kp();
  const [space, setSpace] = useState(0);
  const [panelH, setPanelH] = useState(PANEL_GUESS);

  const room = space || Math.max(200, height - insets.top - HEADER - PANEL_GUESS - insets.bottom);
  // Never bigger than the design on a phone (a scaled-up picture is not sharp); a tablet may go further.
  const fit = Math.max(0.45, Math.min(width / SCENE.width, room / SCENE.height, width > 600 ? 1.6 : 1));
  const scale = useGlide(fit, { ms: 350 });
  const top = useGlide(Math.min(36, Math.max(0, (room - SCENE.height * fit) / 2)), { ms: 350 });
  const hush = useGlide(quiet ? 1 : 0, { ms: 1200 });
  const night = useGlide(shade, { ms: 900, from: 0.04 });

  const scene = useAnimatedStyle(() => ({ transform: [{ translateY: top.value + 58 * hush.value }, { scale: scale.value * (1 + 0.1 * hush.value) }] }));
  const card = useAnimatedStyle(() => ({ transform: [{ translateY: hush.value * (panelH + 40) }] }));
  const bar = useAnimatedStyle(() => ({ opacity: 1 - hush.value, transform: [{ translateY: -16 * hush.value }] }));
  const hint = useAnimatedStyle(() => ({ opacity: hush.value, transform: [{ translateY: 12 * (1 - hush.value) }] }));
  const evening = useAnimatedStyle(() => ({ opacity: night.value }));

  return (
    <View style={{ flex: 1, backgroundColor: c.wall, overflow: 'hidden' }}>
      <View style={{ height: insets.top + HEADER }} />
      <View style={{ flex: 1 }} onLayout={(e) => setSpace(Math.round(e.nativeEvent.layout.height))}>
        <Animated.View style={[{ position: 'absolute', left: (width - SCENE.width) / 2, top: 0, width: SCENE.width, height: SCENE.height, transformOrigin: '50% 0%' }, scene]}>
          <View style={{ position: 'absolute', left: -800, right: -800, top: SCENE.floor, height: 1600, backgroundColor: c.floor, borderTopWidth: 7, borderTopColor: c.skirt }} />
          <Svg width={334} height={74} style={{ position: 'absolute', left: 28, top: 458 }}>
            <Ellipse cx={167} cy={37} rx={167} ry={37} fill={c.rug} />
          </Svg>
          <Animated.View style={[{ position: 'absolute', left: -800, right: -800, top: -600, height: 2600, backgroundColor: '#1f1160' }, evening]} />
          {children}
        </Animated.View>
      </View>
      <Animated.View accessibilityElementsHidden={quiet} onLayout={(e) => setPanelH(Math.round(e.nativeEvent.layout.height))} style={[{ borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: s.page, paddingHorizontal: 16, paddingTop: 16, paddingBottom: Math.max(16, insets.bottom) }, card]}>
        <View style={{ width: '100%', maxWidth: 520, alignSelf: 'center' }}>{panel}</View>
      </Animated.View>
      <Animated.View pointerEvents={quiet ? 'none' : 'box-none'} style={[{ position: 'absolute', left: 16, right: 16, top: insets.top + 6, flexDirection: 'row', alignItems: 'center', gap: 10 }, bar]}>
        <RoundBtn icon="arrow_back" label={backLabel} onPress={onBack} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <View style={{ minHeight: 40, maxWidth: '100%', paddingLeft: art ? 10 : 16, paddingRight: 16, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: p.card, boxShadow: `0 3px 0 0 ${s.lip}` }}>
            {art ? <Image source={art} contentFit="contain" style={{ width: 26, height: 26 }} accessible={false} /> : null}
            <T size={16} lh={21} w="900" numberOfLines={1} maxFontSizeMultiplier={1.2} accessibilityRole="header" style={{ flexShrink: 1 }}>
              {title}
            </T>
          </View>
        </View>
        {right ?? <View style={{ width: 44 }} />}
      </Animated.View>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 16, right: 16, bottom: Math.max(28, insets.bottom + 10), alignItems: 'center' }, hint]}>
        {quiet ? (
          <View style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 20, backgroundColor: p.card, boxShadow: `0 3px 0 0 ${s.lip}` }}>
            <T size={15} lh={20} w="800">
              {wakeLabel}
            </T>
          </View>
        ) : null}
      </Animated.View>
      {quiet ? <Pressable accessibilityRole="button" accessibilityLabel={wakeLabel} onPress={onWake} style={StyleSheet.absoluteFill} /> : null}
    </View>
  );
}
