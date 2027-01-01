import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { images } from '@/assets';
import { Choices, SoftFoot, SoftState, softPage } from '@/components/exam-centre/ExamParts';
import { Btn, Col, Row, T, kp } from '@/components/kit';
import { SoftCard, TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { BookCover, coverFor } from '@/components/library/Booklet';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import { useLibraryActions } from '@/library/useLibraryActions';
import { useTyped } from '@/library/useTyped';
import { spoken, usePaperWork } from '@/library/work';
import { useAcademicProfile } from '@/store/academic';

/** Sits a past paper like the exam: how long there is, then the seal is broken and the clock starts over the paper. */

const TIMES = [60, 90, 120, 180];
const SEAL_MS = 550;

export default function PaperSitScreen() {
  const t = useT();
  const p = kp();
  const router = useRouter();
  const calm = useReducedMotion();
  const { id, from } = useLocalSearchParams<{ id?: string; from?: string }>();
  const path = useAcademicProfile().path;
  const actions = useLibraryActions(path);
  const paper = id ? actions.localById.get(id)?.paper : undefined;
  // The typed version prints how long the paper lasts.
  const says = useTyped(paper)?.durationMinutes ?? null;
  const [picked, setPicked] = useState<number | null>(null);
  const minutes = picked ?? says ?? 120;
  const times = says && !TIMES.includes(says) ? [...TIMES.filter((m) => m !== 60), says].sort((a, b) => a - b) : TIMES;
  const [going, setGoing] = useState(false);
  const seal = useSharedValue(0);
  const grow = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/paper-library'));

  const start = () => {
    if (going || !paper) return;
    setGoing(true);
    haptic.success();
    playEvent('timer.start');
    seal.value = withTiming(1, { duration: calm ? 0 : SEAL_MS, easing: Easing.in(Easing.quad) });
    grow.value = withDelay(calm ? 0 : SEAL_MS, withTiming(1, { duration: calm ? 0 : 450, easing: Easing.inOut(Easing.cubic) }));
    timer.current = setTimeout(
      () => {
        usePaperWork.getState().start(paper.id, minutes * 60);
        if (from === 'reader' && router.canGoBack()) router.back();
        else router.replace({ pathname: '/paper-reader', params: { id: paper.id, page: '1' } });
      },
      calm ? 0 : SEAL_MS + 420,
    );
  };

  const book = useAnimatedStyle(() => ({ opacity: 1 - grow.value, transform: [{ translateY: grow.value * 60 }, { scale: 1 + grow.value * 0.7 }] }));
  const rest = useAnimatedStyle(() => ({ opacity: 1 - grow.value }));

  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      {...softPage()}
      footer={
        paper ? (
          <SoftFoot>
            <Btn tone="gold" label={t('sit.go')} disabled={going} onPress={start} />
          </SoftFoot>
        ) : undefined
      }
    >
      <TitleRow title={t('sit.title')} onBack={back} label={t('qr.back')} />
      {!paper ? (
        <View style={{ paddingHorizontal: 16 }}>
          {actions.local.ready ? (
            <SoftState image={images.thinking} title={t('read.missing')} body={t('read.missingBody')}>
              <Btn tone="violet" label={t('book.toShelf')} onPress={() => router.navigate('/paper-library')} />
            </SoftState>
          ) : null}
        </View>
      ) : (
        <>
          <Animated.View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[{ alignSelf: 'center', width: 174, height: 232, marginTop: 8, zIndex: 2 }, book]}>
            <BookCover {...coverFor(paper)} width={174} height={220} />
            <Half v={seal} left />
            <Half v={seal} />
            <Wax v={seal} />
          </Animated.View>
          <Animated.View style={[{ paddingHorizontal: 16, paddingTop: 26, gap: 14 }, rest]}>
            <View>
              <T size={22} lh={28} w="900" center accessibilityRole="header">
                {t('sit.howLong')}
              </T>
              <T lh={21} w="700" center color={p.sub} style={{ marginTop: 4 }}>
                {says ? t('sit.says', { time: spoken(says * 60) }) : t('sit.look')}
              </T>
            </View>
            <Choices label={t('sit.howLong')} items={times.map((m) => ({ key: m, label: spoken(m * 60) }))} value={minutes} onChange={setPicked} size={16} />
            <SoftCard style={{ paddingVertical: 10, paddingHorizontal: 14, marginTop: 6 }}>
              <Row gap={12}>
                <Image source={images.writing} contentFit="contain" style={{ width: 54, height: 68 }} accessible={false} accessibilityIgnoresInvertColors />
                <Col f1>
                  <T lh={21} w="700">
                    {t('sit.paper')}
                  </T>
                </Col>
              </Row>
            </SoftCard>
          </Animated.View>
        </>
      )}
    </Screen>
  );
}

/** Half of the paper band around the booklet; it falls away when the seal breaks. */
function Half({ v, left }: { v: SharedValue<number>; left?: boolean }) {
  const side = left ? -1 : 1;
  const style = useAnimatedStyle(() => ({ opacity: 1 - Math.max(0, v.value * 2 - 1), transform: [{ translateX: side * 60 * v.value }, { translateY: 140 * v.value }, { rotate: `${side * 36 * v.value}deg` }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left: left ? -12 : 82, top: 120 }, style]}>
      <Svg width={104} height={40} viewBox="0 0 104 40">
        <Path d={left ? 'M0 0H104L96 8 104 16 96 24 104 32 98 40H0Z' : 'M4 0H104V40H0L6 32 0 24 6 16 0 8Z'} fill="#FFC93C" />
      </Svg>
    </Animated.View>
  );
}

function Wax({ v }: { v: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ opacity: 1 - Math.max(0, v.value * 2 - 1), transform: [{ translateY: 170 * v.value }, { rotate: `${60 * v.value}deg` }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left: 58, top: 111, width: 58, height: 58, borderRadius: 29, backgroundColor: '#d9a313', borderWidth: 4, borderColor: '#FFC93C', alignItems: 'center', justifyContent: 'center' }, style]}>
      <ArtIcon name="ui-clock" size={40} />
    </Animated.View>
  );
}
