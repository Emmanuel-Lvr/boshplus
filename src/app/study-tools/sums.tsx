import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { images } from '@/assets';
import { Btn, Row, T, kp } from '@/components/kit';
import { RoundBtn } from '@/components/kit/SoftParts';
import { CutEdge, PAPER } from '@/components/tools/PaperRoll';
import { Quiet, ToolPage, useNum } from '@/components/tools/ToolKit';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import { useSettingsStore } from '@/store/settings';
import { formatNumber, groupDigits } from '@/studytools/math/format';
import { writtenSum } from '@/studytools/math/local';
import { useStudyToolsStore, type HistoryEntry } from '@/studytools/store';

/** The calculator's whole paper roll: tap a sum to use it again, or tear it off (and bring it back, if that was a mistake). */
export default function SumsScreen() {
  const router = useRouter();
  const t = useT();
  const num = useNum();
  const language = useSettingsStore((s) => s.language);
  const written = (sum: string) => writtenSum(sum, language);
  const calm = useReducedMotion();
  const history = useStudyToolsStore((s) => s.history);
  const clearHistory = useStudyToolsStore((s) => s.clearHistory);
  const restoreHistory = useStudyToolsStore((s) => s.restoreHistory);
  /** What was torn off, still falling or already gone. */
  const [torn, setTorn] = useState<HistoryEntry[] | null>(null);
  const fall = useSharedValue(0);
  const paper = useAnimatedStyle(() => ({ transform: [{ translateX: 60 * fall.value }, { translateY: 760 * fall.value }, { rotate: `${14 * fall.value}deg` }] }));

  const back = () => (router.canGoBack() ? router.back() : router.replace('/study-tools/calculator'));
  const tear = () => {
    haptic.warning();
    playEvent('item.deleted');
    setTorn(history);
    fall.value = calm ? 1 : withTiming(1, { duration: 850, easing: Easing.bezier(0.5, 0, 0.9, 0.6) });
    clearHistory();
  };
  const undo = () => {
    haptic.tap();
    if (torn) restoreHistory(torn);
    setTorn(null);
    fall.value = calm ? 0 : withTiming(0, { duration: 700, easing: Easing.out(Easing.cubic) });
  };
  const lines = torn ?? history;
  const answer = (h: HistoryEntry) => num(groupDigits(formatNumber(h.result)));

  return (
    <ToolPage
      title={t('tl.roll.title')}
      fallback="/study-tools/calculator"
      right={history.length > 0 ? <RoundBtn icon="ios_share" label={t('tl.roll.share')} onPress={() => void Share.share({ message: [t('tl.roll.head'), ...history.map((h) => `${written(h.expression)} = ${num(formatNumber(h.result))}`)].join('\n') }).catch(() => {})} /> : undefined}
      footer={
        <>
          <Btn label={t('tl.roll.back')} tone="violet" onPress={back} />
          {history.length > 0 || torn ? <Quiet label={torn ? t('tl.roll.undo') : t('tl.roll.tear')} tone={torn ? 'ink' : 'no'} onPress={torn ? undo : tear} /> : null}
        </>
      }
    >
      <View style={{ minHeight: 420, overflow: 'hidden' }}>
        {history.length === 0 ? (
          <View style={{ alignItems: 'center', gap: 6, paddingTop: 90 }}>
            <Image source={images.mascot} contentFit="contain" style={{ width: 120, height: 150 }} accessible={false} accessibilityIgnoresInvertColors />
            <T size={21} lh={27} w="900" center>
              {t('tl.roll.clean')}
            </T>
            <T size={15} lh={21} w="700" center color={kp().sub}>
              {t('tl.roll.cleanNote')}
            </T>
          </View>
        ) : null}
        {lines.length > 0 ? (
          <Animated.View pointerEvents={torn ? 'none' : 'auto'} accessibilityElementsHidden={!!torn} importantForAccessibility={torn ? 'no-hide-descendants' : 'auto'} style={[{ paddingHorizontal: 14, transformOrigin: '0% 100%' }, torn ? { position: 'absolute', left: 0, right: 0, top: 0 } : null, paper]}>
            <CutEdge />
            <View style={{ backgroundColor: PAPER.bg, paddingHorizontal: 20, paddingTop: 6, paddingBottom: 14 }}>
              <View style={{ borderBottomWidth: 2, borderBottomColor: PAPER.ink }}>
                <T size={17} lh={40} w="900" center color={PAPER.ink} maxFontSizeMultiplier={1.2}>
                  {t('tl.roll.head')}
                </T>
              </View>
              {lines.map((h) => (
                <Pressable
                  key={h.id}
                  accessibilityRole="button"
                  accessibilityLabel={t('tl.calc.use', { sum: written(h.expression), n: answer(h) })}
                  onPress={() => {
                    haptic.tap();
                    router.dismissTo({ pathname: '/study-tools/calculator', params: { expr: h.expression, again: String(Date.now()) } });
                  }}
                >
                  {({ pressed }) => (
                    <Row between gap={10} style={{ minHeight: 48, borderBottomWidth: 1.5, borderStyle: 'dashed', borderBottomColor: PAPER.line, backgroundColor: pressed ? '#f1ecff' : undefined }}>
                      <T size={18} lh={24} w="700" color={PAPER.sub} style={{ flex: 1 }} numberOfLines={2}>
                        {written(h.expression)}
                      </T>
                      <T size={20} lh={26} w="900" color={PAPER.ink} numberOfLines={1}>
                        {`= ${answer(h)}`}
                      </T>
                    </Row>
                  )}
                </Pressable>
              ))}
              <T size={14} lh={20} w="700" center color={PAPER.sub} style={{ marginTop: 14 }}>
                {lines.length === 1 ? t('tl.roll.one') : t('tl.roll.count', { n: lines.length })}
              </T>
            </View>
            <CutEdge down />
          </Animated.View>
        ) : null}
      </View>
    </ToolPage>
  );
}
