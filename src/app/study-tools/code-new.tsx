import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Btn, Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard } from '@/components/kit/SoftParts';
import { Cartridge, CARTRIDGE, CartridgeShelves } from '@/components/tools/code/Cartridge';
import { Computer, LanguageScreen, OllieScreen, ScreenOn } from '@/components/tools/code/Computer';
import { Head, Quiet, ToolPage } from '@/components/tools/ToolKit';
import { SheetIn } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import { useSettingsStore } from '@/store/settings';
import { examplesFor, type Example } from '@/studytools/code/examples';
import { isLanguageId, LANGUAGES, type LanguageId } from '@/studytools/code/languages';
import { emptyPage, programFrom } from '@/studytools/code/start';
import { MAX_PROGRAMS } from '@/studytools/code/store';
import { exampleIn, languageLimits, languageName } from '@/studytools/code/words';

const COMPUTER = 226;
const SHELVES_TOP = COMPUTER + 38;
/** From one shelf to the next: a cartridge, its plank and the gap between them. */
const SHELF_STEP = CARTRIDGE.h + 29;
const FLY_MS = 750;

/** The chosen cartridge flies from its place on the shelf into the slot, behind the front of the computer. */
function Flying({ language, width, onIn }: { language: LanguageId; width: number; onIn: () => void }) {
  const calm = useReducedMotion();
  const at = LANGUAGES.findIndex((l) => l.id === language);
  const gap = (width - 20 - 3 * CARTRIDGE.w) / 2;
  const dx = 10 + (at % 3) * (CARTRIDGE.w + gap) - (width - CARTRIDGE.w) / 2;
  const dy = SHELVES_TOP + Math.floor(at / 3) * SHELF_STEP - (COMPUTER - 14);
  const v = useSharedValue(calm ? 1 : 0);
  useEffect(() => {
    if (!calm) v.value = withTiming(1, { duration: FLY_MS, easing: Easing.bezier(0.4, 0, 0.3, 1.05) });
    const id = setTimeout(onIn, calm ? 0 : FLY_MS);
    return () => clearTimeout(id);
    // Once, as it is picked: `onIn` only sets a flag.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - v.value) * dx }, { translateY: (1 - v.value) * dy }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left: (width - CARTRIDGE.w) / 2, top: COMPUTER - 14 }, anim]}>
      <Cartridge language={language} />
    </Animated.View>
  );
}

/** The shelves, dropping out of the way once a cartridge has left them. */
function Shelves({ taken, onPick }: { taken: LanguageId | null; onPick: (l: LanguageId) => void }) {
  const calm = useReducedMotion();
  const v = useSharedValue(taken && calm ? 1 : 0);
  useEffect(() => {
    v.value = taken ? (calm ? 1 : withDelay(400, withTiming(1, { duration: 420, easing: Easing.in(Easing.quad) }))) : 0;
  }, [calm, taken, v]);
  const anim = useAnimatedStyle(() => ({ opacity: 1 - v.value, transform: [{ translateY: v.value * 120 }] }));
  return (
    <Animated.View pointerEvents={taken ? 'none' : 'auto'} accessibilityElementsHidden={!!taken} importantForAccessibility={taken ? 'no-hide-descendants' : 'auto'} style={[{ position: 'absolute', left: 0, right: 0, top: SHELVES_TOP }, anim]}>
      <CartridgeShelves onPick={onPick} taken={taken ?? undefined} />
    </Animated.View>
  );
}

/** A new program: push a cartridge into Ollie's computer, then start with an empty page or an example. */
export default function CodeNew() {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const lang = useSettingsStore((s) => s.language);
  const width = useWindowDimensions().width - 32;
  const params = useLocalSearchParams<{ language?: string }>();
  const [picked, setPicked] = useState<LanguageId | null>(() => (isLanguageId(params.language) ? params.language : null));
  const [ready, setReady] = useState(false);
  const running = picked !== null && ready;

  const start = (page: Pick<Example, 'language' | 'title' | 'files' | 'input'>) => {
    const id = programFrom(page);
    if (!id) {
      Alert.alert(t('tl.code.full'), t('tl.code.fullBody', { n: MAX_PROGRAMS }));
      return;
    }
    // In place of this page, so Back from the editor goes to the computer and not to the cartridges.
    router.replace({ pathname: '/study-tools/code-editor', params: { program: id } });
  };

  const examples = picked ? examplesFor(picked).map((e) => exampleIn(e, lang)) : [];
  const limits = picked ? languageLimits(picked, lang) : undefined;
  return (
    <ToolPage title={t('tl.code.new')} fallback="/study-tools/code">
      <View style={{ minHeight: SHELVES_TOP + 2 * SHELF_STEP }}>
        <Shelves taken={picked} onPick={setPicked} />
        {picked ? (
          <Flying
            key={picked}
            language={picked}
            width={width}
            onIn={() => {
              setReady(true);
              playEvent('chip.on');
              haptic.success();
            }}
          />
        ) : null}
        <Computer height={COMPUTER} on={running}>
          {running ? (
            <ScreenOn>
              <LanguageScreen language={picked} />
            </ScreenOn>
          ) : (
            <OllieScreen text={t('tl.code.pick')} />
          )}
        </Computer>
        {running ? (
          <SheetIn style={{ marginTop: 92 }}>
            <Btn tone="gold" label={t('tl.code.empty')} onPress={() => start(emptyPage(picked, picked === 'web' ? t('tl.code.minePage') : t('tl.code.mine', { name: languageName(picked, lang) })))} />
            <Head title={t('tl.code.orExample')} style={{ marginTop: 18, marginBottom: 8 }} />
            <SoftCard style={{ paddingVertical: 2 }}>
              {examples.map((e, i) => (
                <Pressable key={e.id} accessibilityRole="button" accessibilityLabel={`${e.title}. ${e.about}`} onPress={() => start(e)}>
                  {({ pressed }) => (
                    <Row gap={10} style={{ minHeight: 62, paddingVertical: 8, opacity: pressed ? 0.6 : 1, borderTopWidth: i === 0 ? 0 : 1.5, borderTopColor: p.line }}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <T size={16} lh={21} w="900">
                          {e.title}
                        </T>
                        <T size={14} lh={19} w="700" color={p.sub}>
                          {e.about}
                        </T>
                      </View>
                      <Ms name="chevron_right" size={24} color={soft().ink} />
                    </Row>
                  )}
                </Pressable>
              ))}
            </SoftCard>
            {limits ? (
              <T size={14} lh={20} w="700" color={p.sub} style={{ marginTop: 12 }}>
                {limits}
              </T>
            ) : null}
            <View style={{ marginTop: 6 }}>
              <Quiet
                label={t('tl.code.otherLanguage')}
                onPress={() => {
                  setPicked(null);
                  setReady(false);
                }}
              />
            </View>
          </SheetIn>
        ) : null}
      </View>
    </ToolPage>
  );
}
