import { Image } from 'expo-image';
import { useEffect, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { useRun, type Run } from '@/components/invite/run';
import { Btn, Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Rich, RoundBtn } from '@/components/kit/SoftParts';
import { EASE, kf } from '@/components/moments/kit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { SlideUp } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import type { LocalSit } from '@/mock/store';
import type { MockQuestion } from '@/mock/types';
import { isDark } from '@/theme';

const IN_MS = 520;
const BAR = 48;

/** One of the three messages that share one place: the pace, no signal, signal back. */
function Note({ at, bg, children }: { /** -1 above, 0 in view, 1 below. */ at: number; bg: string; children: ReactNode }) {
  const calm = useReducedMotion();
  const y = useSharedValue(at * (BAR + 8));
  useEffect(() => {
    y.set(calm ? at * (BAR + 8) : withTiming(at * (BAR + 8), { duration: 420, easing: Easing.out(Easing.back(1.2)) }));
  }, [at, calm, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <Animated.View accessibilityElementsHidden={at !== 0} importantForAccessibility={at === 0 ? 'auto' : 'no-hide-descendants'} style={[{ position: 'absolute', left: 0, right: 0, top: 0, height: BAR, paddingHorizontal: 14, borderRadius: 16, backgroundColor: bg, flexDirection: 'row', alignItems: 'center', gap: 9 }, style]}>
      {children}
    </Animated.View>
  );
}

/** How the paper is going: against the clock, and whether the answers are getting through. */
export function SitBanner({ net, pace }: { net: 'ok' | 'gone' | 'back'; pace: string }) {
  const t = useT();
  const p = kp();
  const dark = isDark();
  const words = (text: string, color: string) => (
    <T size={14} lh={18} w="800" color={color} numberOfLines={2} style={{ flex: 1 }}>
      {text}
    </T>
  );
  const amber = dark ? p.goldInk : '#5c4300';
  const green = dark ? p.mintInk : '#0a5c2a';
  return (
    <View accessibilityLiveRegion="polite" style={{ height: BAR, borderRadius: 16, overflow: 'hidden' }}>
      <Note at={net === 'ok' ? 0 : -1} bg={dark ? soft().track : '#e9e3ff'}>
        <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: '#11803c' }} />
        {words(pace, soft().ink)}
      </Note>
      <Note at={net === 'gone' ? 0 : net === 'back' ? -1 : 1} bg={dark ? p.goldBg : '#fff1c9'}>
        <Ms name="cloud_off" size={22} color={amber} />
        {words(t('mock.netGone'), amber)}
      </Note>
      <Note at={net === 'back' ? 0 : 1} bg={dark ? p.mintBg : '#dcf7e6'}>
        <Ms name="check" size={22} color={green} />
        {words(t('mock.netBack'), green)}
      </Note>
    </View>
  );
}

/** How many are answered, with a green line where an even pace would be by now. */
export function PaceBar({ answered, total, at }: { answered: number; total: number; at: number | null }) {
  const calm = useReducedMotion();
  const part = (answered / total) * 100;
  const w = useSharedValue(part);
  useEffect(() => {
    w.set(calm ? part : withTiming(part, { duration: 450, easing: Easing.out(Easing.back(1.4)) }));
  }, [calm, part, w]);
  const fill = useAnimatedStyle(() => ({ width: `${Math.min(100, Math.max(0, w.value))}%` }));
  return (
    <View style={{ height: 22, justifyContent: 'center' }}>
      <View style={{ height: 12, borderRadius: 6, backgroundColor: isDark() ? soft().track : '#dcd5fb', overflow: 'hidden' }}>
        <Animated.View style={[{ height: 12, borderRadius: 6, backgroundColor: '#7c4dff' }, fill]} />
      </View>
      {at === null ? null : <View style={{ position: 'absolute', left: `${Math.min(99, (at / total) * 100)}%`, top: 0, width: 5, height: 22, borderRadius: 3, backgroundColor: '#11803c', borderWidth: 1, borderColor: soft().page }} />}
    </View>
  );
}

/** One question of the paper. It slides in from the side it comes from; the letter chosen is stamped. */
export function SitQuestion({ question, n, total, choice, flagged, from, onChoose, onFlag }: { question: MockQuestion; n: number; total: number; choice: number | null; flagged: boolean; from: 1 | -1; onChoose: (i: number) => void; onFlag: () => void }) {
  const t = useT();
  const run = useRun(IN_MS, { auto: true });
  const wave = useRun(450);
  const long = question.prompt.length > 170;
  const slide = useAnimatedStyle(() => ({ opacity: kf(run.t.value, IN_MS, [[0, 0], [60, 1]]), transform: [{ translateX: kf(run.t.value, IN_MS, [[0, 60 * from], [72, 0]], EASE.soft) }] }));
  const flag = useAnimatedStyle(() => ({ transform: [{ rotate: `${kf(wave.t.value, 450, [[0, -30], [50, 14], [100, 0]], EASE.out)}deg` }, { translateY: kf(wave.t.value, 450, [[0, 6], [50, 0]]) }] }));
  return (
    <View style={{ gap: 14 }}>
      <Animated.View style={[{ borderRadius: 20, backgroundColor: kp().card, marginBottom: 4, boxShadow: `0 4px 0 0 ${soft().lip}`, overflow: 'hidden' }, slide]}>
        <Row gap={8} style={{ minHeight: 54, paddingVertical: 5, paddingLeft: 16, paddingRight: 6, backgroundColor: '#7c4dff' }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={15} lh={19} w="900" color="#ffffff">
              {t('mock.questionOf', { n, total })}
            </T>
            <T size={14} lh={18} w="700" color="#ffffff" numberOfLines={1}>
              {question.topic}
            </T>
          </View>
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel={t('mock.flag')}
            accessibilityState={{ checked: flagged }}
            onPress={() => {
              haptic.select();
              if (!flagged) wave.play();
              onFlag();
            }}
          >
            <View style={{ height: 44, paddingLeft: 9, paddingRight: 12, borderRadius: 14, backgroundColor: flagged ? '#FFC93C' : 'rgba(255,255,255,0.18)', flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Animated.View style={[{ transformOrigin: '20% 100%' }, flagged ? flag : null]}>
                <Ms name="flag" size={20} color={flagged ? '#4a3700' : '#ffffff'} fill={flagged} />
              </Animated.View>
              <T size={14} lh={18} w="900" color={flagged ? '#4a3700' : '#ffffff'}>
                {flagged ? t('mock.flagged') : t('mock.flag')}
              </T>
            </View>
          </Pressable>
        </Row>
        <Rich text={question.prompt} size={long ? 17 : 20} lh={long ? 25 : 28} w="800" accessibilityRole="header" style={{ padding: 16, paddingBottom: 18 }} />
      </Animated.View>
      <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
        {question.options.map((text, i) => (
          <Option key={i} i={i} text={text} on={choice === i} run={run} from={from} onPress={() => onChoose(i)} />
        ))}
      </View>
    </View>
  );
}

function Option({ i, text, on, run, from, onPress }: { i: number; text: string; on: boolean; run: Run; from: 1 | -1; onPress: () => void }) {
  const p = kp();
  const s = soft();
  const hit = useRun(300);
  const line = on ? '#7c4dff' : s.lip;
  const slide = useAnimatedStyle(() => {
    const at = 8 + i * 7;
    return { opacity: kf(run.t.value, IN_MS, [[at, 0], [at + 50, 1]]), transform: [{ translateX: kf(run.t.value, IN_MS, [[at, 60 * from], [at + 62, 0]], EASE.soft) }] };
  });
  const stamp = useAnimatedStyle(() => ({ transform: [{ scale: kf(hit.t.value, 300, [[0, 1.7], [60, 0.88], [100, 1]], EASE.out) }, { rotate: `${kf(hit.t.value, 300, [[0, -14], [60, 0]])}deg` }] }));
  return (
    <Animated.View style={slide}>
      <Pressable
        accessibilityRole="radio"
        accessibilityLabel={`${'ABCDE'[i]}. ${text}`}
        accessibilityState={{ checked: on }}
        onPress={() => {
          haptic.select();
          if (!on) hit.play();
          onPress();
        }}
        style={{ marginBottom: 3 }}
      >
        {({ pressed }) => (
          <View style={[{ minHeight: 56, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 16, borderWidth: 2, borderColor: line, backgroundColor: on ? (isDark() ? s.wash : '#ede7ff') : p.card, flexDirection: 'row', alignItems: 'center', gap: 12 }, pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 3px 0 0 ${line}` }]}>
            <Animated.View style={[{ width: 34, height: 34, borderRadius: 10, backgroundColor: on ? '#7c4dff' : s.track, alignItems: 'center', justifyContent: 'center' }, on ? stamp : null]}>
              <T size={15} lh={20} w="900" color={on ? '#ffffff' : s.ink} maxFontSizeMultiplier={1.1}>
                {'ABCDE'[i]}
              </T>
            </Animated.View>
            <Rich text={text} size={17} lh={23} w="800" style={{ flex: 1 }} />
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

/** All the questions at a glance, and handing in: asked once more, with what is still empty. */
export function PaperMap({ sit, view, left, onJump, onAsk, onClose, onHandIn }: { sit: LocalSit; view: 'map' | 'ask' | null; left: string; onJump: (i: number) => void; onAsk: () => void; onClose: () => void; onHandIn: () => void }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const insets = useSafeAreaInsets();
  const total = sit.questions.length;
  const empty = sit.answers.filter((a) => a === null).length;
  return (
    <Modal visible={view !== null} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('mock.close')} onPress={onClose} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(25,25,48,0.55)' }} />
        <SlideUp>
          <View accessibilityViewIsModal style={{ paddingTop: 14, paddingHorizontal: 16, paddingBottom: Math.max(18, insets.bottom + 8), borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: p.card }}>
            <Row gap={10} style={{ marginBottom: 6 }}>
              <T size={21} lh={27} w="900" accessibilityRole="header" style={{ flex: 1 }}>
                {view === 'ask' ? t('mock.handInAsk') : t('mock.mapTitle', { n: total })}
              </T>
              <RoundBtn icon="close" label={t('mock.close')} onPress={onClose} />
            </Row>
            {view === 'ask' ? (
              <View style={{ alignItems: 'center' }}>
                <Image source={images.thinking} contentFit="contain" style={{ width: 120, height: 120 }} accessible={false} accessibilityIgnoresInvertColors />
                <T size={17} lh={25} w="800" center style={{ marginVertical: 12 }}>
                  {empty === 0 ? t('mock.handInFull', { time: left }) : empty === 1 ? t('mock.handInEmpty1', { time: left }) : t('mock.handInEmpty', { n: empty, time: left })}
                </T>
                <View style={{ alignSelf: 'stretch', gap: 8 }}>
                  <Btn tone="gold" label={t('mock.keepWorking')} onPress={onClose} />
                  <Btn sm tone="lilac" label={t('mock.handInNow')} onPress={onHandIn} />
                </View>
              </View>
            ) : (
              <>
                <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', paddingTop: 4 }}>
                  {sit.answers.map((a, i) => {
                    const flagged = sit.flags[i];
                    const done = a !== null;
                    const state = flagged ? t('mock.kFlagged') : done ? t('mock.kAnswered') : t('mock.kEmpty');
                    return (
                      <Pressable key={i} accessibilityRole="button" accessibilityLabel={t('mock.a11yCell', { n: i + 1, state })} accessibilityState={{ selected: i === sit.current }} onPress={() => onJump(i)} style={{ width: '12.5%', padding: 2 }}>
                        <View style={{ height: 42, borderRadius: 10, borderWidth: 3, alignItems: 'center', justifyContent: 'center', borderColor: i === sit.current ? p.text : flagged ? '#FFC93C' : done ? '#7c4dff' : s.lip, backgroundColor: flagged ? (isDark() ? p.goldBg : '#fff1c9') : done ? (isDark() ? s.wash : '#e4dcff') : p.card }}>
                          <T size={14} lh={18} w="900" color={flagged ? (isDark() ? p.goldInk : '#5c4300') : done ? s.ink : p.sub} maxFontSizeMultiplier={1.1}>
                            {i + 1}
                          </T>
                        </View>
                      </Pressable>
                    );
                  })}
                </ScrollView>
                <Row gap={16} wrap style={{ marginTop: 12, marginBottom: 14 }}>
                  <Key bg={isDark() ? s.wash : '#e4dcff'} line="#7c4dff" label={t('mock.kAnswered')} />
                  <Key bg={isDark() ? p.goldBg : '#fff1c9'} line="#FFC93C" label={t('mock.kFlagged')} />
                  <Key bg={p.card} line={s.lip} label={t('mock.kEmpty')} />
                </Row>
                <Btn tone="gold" label={t('mock.handIn')} onPress={onAsk} />
              </>
            )}
          </View>
        </SlideUp>
      </View>
    </Modal>
  );
}

const Key = ({ bg, line, label }: { bg: string; line: string; label: string }) => (
  <Row gap={6}>
    <View style={{ width: 16, height: 16, borderRadius: 5, borderWidth: 3, borderColor: line, backgroundColor: bg }} />
    <T size={14} lh={18} w="800" color={kp().sub}>
      {label}
    </T>
  </Row>
);

/** The time left. It turns red for the last five minutes. */
export function TimeLeft({ words, late }: { words: string; late: boolean }) {
  const t = useT();
  const p = kp();
  return (
    <View accessible accessibilityRole="timer" accessibilityLabel={t('mock.timeLeft', { time: words })} style={{ height: 42, paddingLeft: 7, paddingRight: 13, borderRadius: 21, backgroundColor: late ? p.roseBg : p.card, marginBottom: 3, boxShadow: `0 3px 0 0 ${soft().lip}`, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <ArtIcon name="ui-clock" size={25} />
      <T size={17} lh={22} w="900" color={late ? p.roseInk : p.text} maxFontSizeMultiplier={1.1} style={{ fontVariant: ['tabular-nums'] }}>
        {words}
      </T>
    </View>
  );
}
