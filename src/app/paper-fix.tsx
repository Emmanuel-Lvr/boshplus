import { Image } from 'expo-image';
import { Redirect, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import Svg from 'react-native-svg';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { images } from '@/assets';
import { QuietLink, SoftFoot, SoftState, softPage } from '@/components/exam-centre/ExamParts';
import { Btn, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Rich, TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { DrawStroke, Moves } from '@/components/onboarding/introMotion';
import { missedOf, toFixNow } from '@/data/paper-fixes';
import { getPaper } from '@/data/past-questions';
import { explainMistakePrompt } from '@/data/tutor-handoff';
import { useT } from '@/i18n';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useAcademicPath } from '@/store/academic';
import { usePapersStore } from '@/store/papers';
import { useSettingsStore } from '@/store/settings';
import { isDark } from '@/theme';

/**
 * The questions missed in a practice paper, one card at a time: the wrong answer struck through, the right one ringed in
 * green, and why. Ollie writes one like it in the tutor, which also marks it.
 */

const RING = 'M30 20C62 2 120 4 138 30c14 24-14 50-62 54C34 87 6 70 8 46 10 26 36 10 84 9';

export default function PaperFixScreen() {
  const t = useT();
  const p = kp();
  const s = soft();
  const router = useRouter();
  const calm = useReducedMotion();
  const language = useSettingsStore((x) => x.language);
  const last = usePapersStore((x) => x.last);
  const paper = getPaper(useAcademicPath(), last?.paperId);
  const all = useMemo(() => {
    if (!last || !paper) return [];
    const missed = missedOf(paper.questions, last.answers);
    return missed.slice(0, toFixNow(missed.length, Math.round((last.correct / last.total) * 100)));
  }, [last, paper]);
  const [at, setAt] = useState(0);
  const away = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const card = useAnimatedStyle(() => ({ opacity: 1 - Math.max(0, away.value * 1.6 - 0.6), transform: [{ translateX: away.value * 420 }, { translateY: away.value * -60 }, { rotate: `${away.value * 16}deg` }] }));
  const back = () => (router.canGoBack() ? router.back() : router.replace('/past-questions'));

  if (!last || !paper) return <Redirect href="/past-questions" />;
  const m = all[at];
  if (!m)
    return (
      <Screen
        tabBar={false}
        bottomPad={24}
        {...softPage()}
        footer={
          <SoftFoot style={{ gap: 2 }}>
            <Btn tone="gold" label={t('result.again')} onPress={() => router.replace({ pathname: '/quiz', params: { paper: paper.id } })} />
            <QuietLink label={t('pr.backPapers')} onPress={() => router.replace('/past-questions')} />
          </SoftFoot>
        }
      >
        <TitleRow title={t('result.title')} onBack={back} label={t('qr.back')} />
        <View style={{ paddingHorizontal: 16 }}>
          <SoftState image={images.celebrate} title={t('fix.done')} body={t('fix.doneBody')} />
        </View>
      </Screen>
    );

  const next = () => {
    if (timer.current) return;
    away.value = withTiming(1, { duration: calm ? 0 : 420, easing: Easing.in(Easing.quad) });
    timer.current = setTimeout(
      () => {
        timer.current = null;
        away.value = 0;
        setAt((n) => n + 1);
      },
      calm ? 0 : 440,
    );
  };
  const { question, picked } = m;
  const dark = isDark();
  const ink = p.text;
  const row = (i: number) => {
    const mine = i === picked;
    const right = i === question.correct;
    return (
      <View key={i} accessible accessibilityLabel={[question.options[i], mine ? t('fix.yours') : right ? t('fix.right') : null].filter(Boolean).join('. ')} style={{ minHeight: 56, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 22, backgroundColor: mine ? p.roseBg : right ? p.mintBg : dark ? s.track : '#f6f3ff' }}>
        <T size={17} lh={22} w="900" color={p.sub}>
          {'ABCDEFGH'[i] ?? i + 1}
        </T>
        <View style={{ flex: 1 }}>
          <View style={{ alignSelf: 'flex-start', minWidth: 22, alignItems: 'center' }}>
            <Rich text={question.options[i]} size={17} lh={23} w="900" color={ink} />
            {mine ? (
              <View pointerEvents="none" style={{ position: 'absolute', left: -5, right: -5, top: '50%', marginTop: -13, height: 26 }}>
                <Svg width="100%" height="100%" viewBox="0 0 70 26" preserveAspectRatio="none">
                  <DrawStroke d="M2 20C20 12 40 15 68 5" length={75} color="#e11d48" width={3} delay={500} duration={500} />
                </Svg>
              </View>
            ) : null}
            {right ? (
              <View pointerEvents="none" style={{ position: 'absolute', left: -14, right: -14, top: -8, bottom: -8 }}>
                <Svg width="100%" height="100%" viewBox="0 0 148 90" preserveAspectRatio="none">
                  <DrawStroke d={RING} length={440} color={dark ? '#6ee7b7' : '#11803c'} width={5} delay={1000} duration={600} />
                </Svg>
              </View>
            ) : null}
          </View>
        </View>
        {mine || right ? (
          <T size={14} lh={19} w="800" center color={mine ? p.roseInk : p.mintInk} style={{ maxWidth: 92 }}>
            {t(mine ? 'fix.yours' : 'fix.right')}
          </T>
        ) : null}
      </View>
    );
  };

  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      {...softPage()}
      footer={
        <SoftFoot style={{ gap: 2 }}>
          <Btn tone="gold" label={t('fix.like')} onPress={() => openTutorWith(explainMistakePrompt(question, picked, language))} />
          <QuietLink label={t(at + 1 < all.length ? 'fix.next' : 'fix.finish')} color={s.ink} onPress={next} />
        </SoftFoot>
      }
    >
      <TitleRow title={t('fix.title', { n: at + 1, total: all.length })} onBack={back} label={t('qr.back')} />
      <View style={{ paddingHorizontal: 16, paddingTop: 6 }}>
        <View>
          {at + 2 < all.length ? <View style={{ position: 'absolute', left: 16, right: 16, top: 12, bottom: -6, borderRadius: 18, backgroundColor: s.lip, transform: [{ rotate: '2deg' }] }} /> : null}
          {at + 1 < all.length ? <View style={{ position: 'absolute', left: 8, right: 8, top: 6, bottom: -4, borderRadius: 18, backgroundColor: p.card, borderWidth: 1, borderColor: s.lip, transform: [{ rotate: '-1.2deg' }] }} /> : null}
          <Animated.View key={question.id} style={[{ borderRadius: 20, backgroundColor: p.card, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 20, marginBottom: 5, boxShadow: `0 5px 0 0 ${s.lip}` }, card]}>
            <T lh={20} w="800" color={s.ink}>
              {question.topic ?? t('read.questionN', { n: m.index + 1 })}
            </T>
            <Rich text={question.prompt} size={20} lh={27} w="900" style={{ marginTop: 4 }} />
            {picked === undefined ? (
              <T lh={21} w="700" color={p.sub} style={{ marginTop: 6 }}>
                {t('result.noAnswer')}
              </T>
            ) : null}
            <View style={{ marginTop: 18, gap: 10 }}>{question.options.map((_, i) => row(i))}</View>
          </Animated.View>
        </View>
        <Moves key={`${question.id}-why`} frames={{ y: [24, 0], opacity: [0, 1] }} delay={1500} duration={450} style={{ marginTop: 26, flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
          <Image source={images.tutor} contentFit="contain" style={{ width: 84, height: 110 }} accessible={false} accessibilityIgnoresInvertColors />
          <View style={{ flex: 1, minWidth: 0, borderRadius: 20, borderBottomLeftRadius: 4, padding: 14, backgroundColor: p.card, marginBottom: 4, boxShadow: `0 4px 0 0 ${s.lip}` }}>
            <Rich text={question.explanation.map((x) => x.text).join('')} size={16} lh={23} w="700" />
          </View>
        </Moves>
      </View>
    </Screen>
  );
}
