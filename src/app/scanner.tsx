import { Image } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, TextInput, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Path, Pattern, Rect } from 'react-native-svg';

import { images } from '@/assets';
import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { scanModes } from '@/data/scanner';
import { useT } from '@/i18n';
import { track } from '@/lib/analytics';
import { ensureAiConsent } from '@/lib/consent';
import { haptic } from '@/lib/haptics';
import { recogniseImage, type ScanMode } from '@/lib/ocr';
import { TutorError } from '@/lib/tutor';
import { useScanStore, type ScanItem } from '@/store/scan';
import { colors, FONT_SCALE_CAP, glass, shadowSm } from '@/theme';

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

function RoundTile({ icon, label, badge, onPress, disabled }: { icon: string; label: string; badge?: string; onPress?: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} className="w-16 items-center gap-1">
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

/** Photos are shrunk before upload: a phone photo is 3-5 MB, but about 1400 px wide is plenty to read printed or handwritten text. */
const MAX_WIDTH = 1400;

async function prepare(asset: ImagePicker.ImagePickerAsset): Promise<{ uri: string; base64: string }> {
  const context = ImageManipulator.manipulate(asset.uri);
  if (asset.width > MAX_WIDTH) context.resize({ width: MAX_WIDTH });
  const rendered = await context.renderAsync();
  const out = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
  if (!out.base64) throw new Error('no data');
  return { uri: out.uri, base64: out.base64 };
}

const timeAgo = (at: number) => {
  const m = Math.round((Date.now() - at) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};

export default function ScannerScreen() {
  const router = useRouter();
  const t = useT();
  const [mode, setMode] = useState(scanModes[0].id);
  const [frameHeight, setFrameHeight] = useState(0);
  const [image, setImage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Set at the first tap on capture or upload, before anything is awaited: a second quick tap cannot start a second scan. */
  const starting = useRef(false);
  const [text, setText] = useState('');
  const [topic, setTopic] = useState('');
  const [hasResult, setHasResult] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const history = useScanStore((st) => st.history);

  const load = (t: string, tp: string) => {
    setText(t);
    setTopic(tp);
    setHasResult(true);
  };

  /** Reads one photo with the server's AI and shows the recognised text for the student to check. */
  const readAsset = async (asset: ImagePicker.ImagePickerAsset) => {
    setImage(asset.uri);
    setHasResult(false);
    setBusy(true);
    try {
      const photo = await prepare(asset);
      setImage(photo.uri);
      const r = await recogniseImage(photo.base64, 'image/jpeg', mode as ScanMode);
      if (!r.text.trim()) {
        Alert.alert(t('scan.unreadTitle'), t('scan.unreadBody'));
      } else {
        load(r.text, r.topic);
        useScanStore.getState().addScan(r.text, r.topic);
        track('scan_done', { mode });
        haptic.success();
      }
    } catch (e) {
      Alert.alert('Scan', e instanceof TutorError ? e.message : 'That photo could not be read. Please try another one.');
    } finally {
      setBusy(false);
    }
  };

  /** Runs one capture or upload at a time, however quickly the buttons are tapped. */
  const once = (run: () => Promise<void>) => async () => {
    if (busy || starting.current) return;
    starting.current = true;
    try {
      await run();
    } finally {
      starting.current = false;
    }
  };

  const capture = once(async () => {
    if (!(await ensureAiConsent())) return;
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        t('scan.cameraOffTitle'),
        t('scan.cameraOffBody'),
        permission.canAskAgain ? [{ text: 'OK' }] : [{ text: t('consent.no'), style: 'cancel' }, { text: t('scan.openSettings'), onPress: () => void Linking.openSettings() }],
      );
      return;
    }
    try {
      const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
      if (!result.canceled && result.assets[0]) await readAsset(result.assets[0]);
    } catch {
      Alert.alert(t('scan.noCameraTitle'), t('scan.noCameraBody'));
    }
  });

  const upload = once(async () => {
    if (!(await ensureAiConsent())) return;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
      if (!result.canceled && result.assets[0]) await readAsset(result.assets[0]);
    } catch {
      Alert.alert('Photos', 'I could not open your photos. Please try again.');
    }
  });

  const toTutor = (prefix = '') => {
    const q = text.trim();
    if (!q) return;
    useScanStore.getState().setPending(`${prefix}${q}`);
    router.push('/tutor');
  };

  const openItem = (item: ScanItem) => {
    setImage(null);
    load(item.text, item.topic);
    setShowHistory(false);
  };

  return (
    <Screen tabBar={false} headerPadding={8} header={<FlowHeader title={t('scan.title')} />} bottomPad={8}>
      <View className="flex-row items-center justify-between px-space-md pb-space-sm pt-space-xs">
        <View className="flex-row items-center gap-space-xs rounded-full px-space-md py-1.5" style={{ backgroundColor: glass(0.9), boxShadow: shadowSm }}>
          <Icon name="auto_awesome" size={16} color={colors.secondary} />
          <Text variant="label-sm" weight="800" className="tracking-tight">
            {t('scan.badge')}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Scanner tips and help"
          onPress={() => Alert.alert(t('scan.title'), t('scan.tipsBody'))}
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
        {image ? (
          <Image source={{ uri: image }} contentFit="contain" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} accessibilityLabel="The photo being scanned" />
        ) : null}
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
          {busy ? <Laser travel={frameHeight} /> : null}
          {!image ? (
            <View className="w-full items-center gap-1.5 rounded-xl p-space-md" style={{ backgroundColor: glass(0.9), boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
              <Image source={images.scan} contentFit="contain" style={{ width: 118, height: 110 }} accessibilityLabel="Ollie scanning a page" />
              <Text variant="label-lg" weight="800" className="text-center">
                {t('scan.heroTitle')}
              </Text>
              <Text variant="body-sm" className="text-center text-on-surface-variant">
                {t('scan.heroBody')}
              </Text>
            </View>
          ) : null}
        </View>

        <View pointerEvents="none" className="absolute bottom-4 left-4 right-4 items-center">
          <View className="flex-row items-center gap-space-xs rounded-full px-space-md py-space-xs" style={{ backgroundColor: 'rgba(46,46,70,0.9)', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
            {busy ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <View className="h-4 w-4 items-center justify-center rounded-full bg-primary-container">
                <Icon name={hasResult ? 'check' : 'light_mode'} size={12} color={colors['on-primary']} />
              </View>
            )}
            <Text variant="label-sm" weight="700" className="tracking-tight text-inverse-on-surface">
              {busy ? t('scan.reading') : hasResult ? topic || t('scan.recognised') : t('scan.hint')}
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
                {t(`scan.mode.${m.id}` as 'scan.mode.single')}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Controls */}
      <View className="flex-row items-center justify-between px-space-md py-space-sm">
        <RoundTile icon="photo_library" label={t('scan.upload')} onPress={upload} disabled={busy} />
        <Pressable accessibilityRole="button" accessibilityLabel="Capture question" onPress={capture} disabled={busy} style={{ opacity: busy ? 0.6 : 1 }}>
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
        <RoundTile icon="history_edu" label={t('scan.history')} badge={history.length ? String(history.length) : undefined} onPress={() => setShowHistory((v) => !v)} />
      </View>

      {showHistory ? (
        <View className="mx-space-md mb-space-md gap-2 rounded-2xl bg-surface-container-lowest p-space-md" style={{ boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
          <Text variant="label-md" weight="800">
            {t('scan.recent')}
          </Text>
          {history.length === 0 ? (
            <Text variant="body-sm" className="text-on-surface-variant">
              {t('scan.none')}
            </Text>
          ) : (
            history.map((h) => (
              <View key={h.id} className="flex-row items-center gap-2 rounded-xl bg-surface-container-low px-3 py-2">
                <Pressable accessibilityRole="button" onPress={() => openItem(h)} className="min-w-0 flex-1">
                  <Text variant="body-sm" weight="600" numberOfLines={2}>
                    {h.text}
                  </Text>
                  <Text variant="label-sm" className="text-on-surface-variant">
                    {h.topic ? `${h.topic} · ` : ''}
                    {timeAgo(h.at)}
                  </Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Delete scan" hitSlop={8} onPress={() => useScanStore.getState().removeScan(h.id)}>
                  <Icon name="close" size={18} color={colors['on-surface-variant']} />
                </Pressable>
              </View>
            ))
          )}
        </View>
      ) : null}

      {/* Result sheet */}
      {hasResult ? (
        <View className="mx-space-md mb-space-md gap-space-sm overflow-hidden rounded-2xl bg-surface-container-lowest p-space-md" style={{ boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
          <View className="mb-1 h-1 w-10 self-center rounded-full bg-outline-variant" />
          <View className="gap-1.5 rounded-xl bg-surface-container-low p-space-sm">
            <View className="flex-row items-center gap-space-xs">
              <Icon name="functions" size={18} color={colors.primary} />
              <Text variant="label-sm" className="flex-1 uppercase tracking-wider text-on-surface-variant">
                {t('scan.resultLabel')}
              </Text>
            </View>
            <TextInput maxFontSizeMultiplier={FONT_SCALE_CAP.input}
              value={text}
              onChangeText={setText}
              multiline
              accessibilityLabel="Recognised question text"
              style={{ minHeight: 90, maxHeight: 220, fontFamily: 'NunitoSans_600SemiBold', fontSize: 15, lineHeight: 22, color: colors['on-surface'], textAlignVertical: 'top' }}
            />
          </View>
          {topic ? (
            <View className="flex-row items-center gap-space-xs rounded-lg bg-surface-container px-space-sm py-1">
              <Icon name="psychology" size={18} color={colors.tertiary} />
              <Text variant="label-md" weight="700" className="flex-1 text-tertiary">
                {topic}
              </Text>
            </View>
          ) : null}
          <TactileButton label={t('scan.solve')} radius={12} labelWeight="800" leadingIcon="auto_awesome" trailingIcon="arrow_forward" disabled={!text.trim()} onPress={() => toTutor()} />
          <Pressable
            accessibilityRole="button"
            disabled={!text.trim()}
            onPress={() => toTutor(`${t('scan.similarPrompt')}\n\n`)}
            className="h-11 flex-row items-center justify-center gap-1.5 rounded-xl bg-surface-container-high"
          >
            <Icon name="cached" size={18} color={colors.primary} />
            <Text variant="label-md" weight="700" className="text-primary">
              {t('scan.similar')}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </Screen>
  );
}
