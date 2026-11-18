import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { FillIcon } from '@/components/home/FillIcon';
import { Bob, Confetti, Pop, Shine } from '@/components/home/HomeFx';
import { HOME, hp } from '@/components/home/palette';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useT, type StringKey } from '@/i18n';
import { FEEDBACK_TOPICS, sendFeedback, type FeedbackTopic } from '@/lib/feedback';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import { isHappy, STAR_WORDS } from '@/lib/rating';
import { playEvent } from '@/lib/sounds';
import { openStoreReview, storeName } from '@/lib/store-review';
import { useRatingStore } from '@/store/rating';
import { useProgress } from '@/store/user';
import { FONT_SCALE_CAP, fontFamilyForWeight } from '@/theme';

type Step = 'pick' | 'low' | 'sent' | 'high';

const TOPIC_KEYS: Record<FeedbackTopic, StringKey> = {
  lessons: 'rate.topic.lessons',
  questions: 'rate.topic.questions',
  ollie: 'rate.topic.ollie',
  papers: 'rate.topic.papers',
  speed: 'rate.topic.speed',
  other: 'rate.topic.other',
};

/** The big blue button of the sheet (or its flat, disabled look). */
function SheetButton({ label, icon, iconFirst, filledStar, shine, disabled, busy, onPress }: { label: string; icon?: string; iconFirst?: boolean; filledStar?: boolean; shine?: boolean; disabled?: boolean; busy?: boolean; onPress: () => void }) {
  const p = hp();
  const fg = disabled ? p.offText : '#ffffff';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled, busy: !!busy }} disabled={disabled || busy} onPressIn={() => haptic.tap()} onPress={onPress} style={{ alignSelf: 'stretch', marginBottom: 5 }}>
      {({ pressed }) => (
        <View style={{ height: 56, borderRadius: 16, overflow: 'hidden', backgroundColor: disabled ? p.offBg : HOME.blue, boxShadow: disabled || pressed ? 'none' : `0 5px 0 0 ${HOME.blueEdge}`, transform: [{ translateY: pressed && !disabled ? 4 : 0 }], flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          {shine && !disabled ? <Shine alpha={0.35} /> : null}
          {busy ? <ActivityIndicator color="#ffffff" /> : null}
          {!busy && iconFirst && filledStar ? <FillIcon name="star" size={22} color={fg} /> : null}
          {!busy && iconFirst && icon ? <Icon name={icon} size={22} color={fg} /> : null}
          {!busy ? (
            <Text variant="label-lg" weight="900" numberOfLines={1} style={{ fontSize: 17, lineHeight: 22, color: fg }}>
              {label}
            </Text>
          ) : null}
          {!busy && !iconFirst && icon && !disabled ? <Icon name={icon} size={22} color={fg} /> : null}
        </View>
      )}
    </Pressable>
  );
}

function QuietLink({ label, onPress }: { label: string; onPress: () => void }) {
  const p = hp();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ marginTop: 4, minHeight: 44, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }}>
      <Text variant="label-lg" weight="800" style={{ fontSize: 15, lineHeight: 20, color: p.sub }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Ollie on his soft round halo, bobbing. */
function OllieHalo({ source, size, halo, label, children }: { source: number; size: { w: number; h: number; box: number; halo: number }; halo: string; label: string; children?: ReactNode }) {
  return (
    <View style={{ width: size.box, height: size.h + 4, alignItems: 'center' }}>
      <View style={{ position: 'absolute', top: 12, width: size.halo, height: size.halo, borderRadius: 999, backgroundColor: halo }} />
      {children}
      <Bob>
        <Image source={source} contentFit="contain" style={{ width: size.w, height: size.h }} accessibilityLabel={label} />
      </Bob>
    </View>
  );
}

/**
 * "Rate the app" as a sheet over Home. Pick a star; 4 or 5 go on to the store, 1 to 3 to a private note for the BoshPlus team
 * (it is not posted anywhere). Rating pays no XP. "Not now" closes it for a month (src/lib/rating.ts).
 */
export default function RateAppScreen() {
  const router = useRouter();
  const t = useT();
  const p = hp();
  const calm = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { name } = useProgress();
  const params = useLocalSearchParams<{ stars?: string }>();
  const first = Math.max(0, Math.min(5, Number(params.stars) || 0));
  const [stars, setStars] = useState(first);
  const [step, setStep] = useState<Step>('pick');
  const [topics, setTopics] = useState<FeedbackTopic[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));
  const notNow = () => {
    useRatingStore.getState().dismiss(dayKey());
    close();
  };
  const onScrim = () => (step === 'sent' ? close() : notNow());
  const play = storeName() === 'play';

  const send = async () => {
    setBusy(true);
    setError(null);
    const failed = await sendFeedback({ stars, topics, note: note.trim() });
    setBusy(false);
    if (failed) {
      haptic.error();
      playEvent('action.failed');
      setError(t(failed === 'offline' ? 'rate.err.offline' : failed === 'signin' ? 'rate.err.signin' : 'rate.err.failed'));
      return;
    }
    haptic.success();
    playEvent('action.saved');
    useRatingStore.getState().markSent();
    setStep('sent');
  };

  const rate = async () => {
    useRatingStore.getState().markRated();
    await openStoreReview();
    close();
  };

  const starRow = (size: number, gap: number, edgeWidth?: boolean) => (
    <View style={{ flexDirection: 'row', gap }}>
      {[1, 2, 3, 4, 5].map((i) => (i <= stars ? <FillIcon key={i} name="star" size={size} color={HOME.yellow} edge={edgeWidth ? p.starEdge : p.starEdge} /> : <Icon key={i} name="star" size={size} color={p.starOff} />))}
    </View>
  );

  const body = () => {
    if (step === 'pick') {
      return (
        <View style={{ alignItems: 'center' }}>
          <View style={{ marginTop: 14 }}>
            <OllieHalo source={images.wave} size={{ w: 104, h: 108, box: 132, halo: 100 }} halo={p.halo} label={t('rate.ollieWave')} />
          </View>
          <Text variant="headline-md" weight="900" accessibilityRole="header" style={{ marginTop: 10, fontSize: 26, lineHeight: 34, color: p.text, textAlign: 'center' }}>
            {t('rate.sheet.title')}
          </Text>
          <Text variant="body-md" style={{ marginTop: 6, fontSize: 15, lineHeight: 22, color: p.sub, textAlign: 'center' }}>
            {t('rate.sheet.sub')}
          </Text>
          <View accessibilityRole="radiogroup" accessibilityLabel={t('rate.group')} style={{ marginTop: 18, flexDirection: 'row', gap: 6 }}>
            {[1, 2, 3, 4, 5].map((i) => {
              const on = i <= stars;
              return (
                <Pressable
                  key={i}
                  accessibilityRole="radio"
                  accessibilityLabel={i === 1 ? t('rate.star1') : t('rate.stars', { n: i })}
                  accessibilityState={{ checked: i === stars }}
                  onPress={() => {
                    haptic.select();
                    setStars(i);
                  }}
                  style={({ pressed }) => ({ width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', transform: [{ translateY: pressed ? 4 : 0 }] })}
                >
                  {on ? (
                    <Pop key={`on-${i}-${stars}`}>
                      <FillIcon name="star" size={48} color={HOME.yellow} edge={p.starEdge} />
                    </Pop>
                  ) : (
                    <Icon name="star" size={48} color={p.starOff} />
                  )}
                </Pressable>
              );
            })}
          </View>
          <Text variant="label-lg" weight="800" accessibilityLiveRegion="polite" style={{ marginTop: 6, fontSize: 15, lineHeight: 20, color: stars > 0 ? p.text : p.sub }}>
            {t(STAR_WORDS[stars])}
          </Text>
          <View style={{ alignSelf: 'stretch', marginTop: 18 }}>
            <SheetButton label={t('rate.continue')} icon="arrow_forward" disabled={stars === 0} onPress={() => setStep(isHappy(stars) ? 'high' : 'low')} />
          </View>
          <QuietLink label={t('rate.notNow')} onPress={notNow} />
        </View>
      );
    }
    if (step === 'low') {
      const canSend = topics.length > 0 || note.trim().length > 0;
      return (
        <View style={{ marginTop: 14, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View accessible accessibilityLabel={stars === 1 ? t('rate.gave1') : t('rate.gave', { n: stars })}>{starRow(24, 1)}</View>
            <Text variant="label-lg" weight="800" numberOfLines={1} style={{ flex: 1, fontSize: 14, lineHeight: 20, color: p.sub }}>
              {t(STAR_WORDS[stars])}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('rate.change')} onPress={() => setStep('pick')} style={{ minHeight: 44, marginVertical: -10, paddingHorizontal: 4, justifyContent: 'center' }}>
              <Text variant="label-lg" weight="900" style={{ fontSize: 14, lineHeight: 20, color: p.primary }}>
                {t('rate.change')}
              </Text>
            </Pressable>
          </View>
          <View style={{ gap: 4 }}>
            <Text variant="headline-md" weight="900" accessibilityRole="header" style={{ fontSize: 22, lineHeight: 28, color: p.text }}>
              {t('rate.low.title')}
            </Text>
            <Text variant="body-md" style={{ fontSize: 15, lineHeight: 22, color: p.sub }}>
              {t('rate.low.sub')}
            </Text>
          </View>
          <View accessibilityLabel={t('rate.low.group')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 3 }}>
            {FEEDBACK_TOPICS.map((id) => {
              const on = topics.includes(id);
              const line = on ? p.chipOnLine : p.line;
              return (
                <Pressable
                  key={id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={t(TOPIC_KEYS[id])}
                  onPress={() => {
                    haptic.select();
                    setTopics((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
                  }}
                >
                  {({ pressed }) => (
                    <View style={{ height: 44, paddingLeft: 10, paddingRight: 14, borderRadius: 999, borderWidth: 1.5, borderColor: line, backgroundColor: on ? p.chipOnBg : p.card, boxShadow: pressed ? 'none' : `0 3px 0 0 ${line}`, transform: [{ translateY: pressed ? 3 : 0 }], flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Icon name={on ? 'check' : 'add'} size={18} color={on ? p.chipOnFg : p.text} />
                      <Text variant="label-lg" weight="800" style={{ fontSize: 14, lineHeight: 18, color: on ? p.chipOnFg : p.text }}>
                        {t(TOPIC_KEYS[id])}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
          <View style={{ gap: 6 }}>
            <Text variant="label-md" weight="800" nativeID="rate-note-label" style={{ fontSize: 13, lineHeight: 16, color: p.text }}>
              {t('rate.low.more')}
            </Text>
            <TextInput
              accessibilityLabelledBy="rate-note-label"
              accessibilityLabel={t('rate.low.more')}
              value={note}
              onChangeText={setNote}
              placeholder={t('rate.low.placeholder')}
              placeholderTextColor="#757688"
              multiline
              maxLength={1000}
              textAlignVertical="top"
              maxFontSizeMultiplier={FONT_SCALE_CAP.input}
              style={{ height: 88, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 16, borderWidth: 1.5, borderColor: p.field, backgroundColor: p.bg, fontFamily: fontFamilyForWeight('400'), fontSize: 15, lineHeight: 22, color: p.text }}
            />
          </View>
          {error ? (
            <Text variant="label-md" weight="800" accessibilityLiveRegion="assertive" style={{ fontSize: 13, lineHeight: 18, color: p.roseInk }}>
              {error}
            </Text>
          ) : null}
          <SheetButton label={t('rate.low.send')} icon="send" disabled={!canSend} busy={busy} onPress={send} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <Icon name="lock" size={16} color={p.sub} />
            <Text variant="label-md" style={{ flexShrink: 1, fontSize: 13, lineHeight: 18, color: p.sub }}>
              {t('rate.low.private')}
            </Text>
          </View>
        </View>
      );
    }
    if (step === 'sent') {
      return (
        <View accessibilityLiveRegion="polite" style={{ marginTop: 14, alignItems: 'center' }}>
          <OllieHalo source={images.wave} size={{ w: 104, h: 108, box: 132, halo: 100 }} halo={p.halo} label={t('rate.ollieWave')}>
            <Pop delay={250} style={{ position: 'absolute', right: 4, top: 4, zIndex: 2 }}>
              <View style={{ width: 36, height: 36, borderRadius: 999, backgroundColor: HOME.mint, boxShadow: `0 3px 0 0 ${HOME.mintEdge}`, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="check" size={24} color="#ffffff" />
              </View>
            </Pop>
          </OllieHalo>
          <Text variant="headline-md" weight="900" accessibilityRole="header" style={{ marginTop: 10, fontSize: 26, lineHeight: 34, color: p.text, textAlign: 'center' }}>
            {t('rate.sent.title', { name })}
          </Text>
          <Text variant="body-md" style={{ marginTop: 6, fontSize: 15, lineHeight: 22, color: p.sub, textAlign: 'center' }}>
            {t('rate.sent.sub')}
          </Text>
          <View style={{ alignSelf: 'stretch', marginTop: 20 }}>
            <SheetButton label={t('rate.sent.home')} onPress={close} />
          </View>
        </View>
      );
    }
    return (
      <View style={{ alignItems: 'center' }}>
        <View style={{ marginTop: 14, width: 200, height: 124 }}>
          <View style={{ position: 'absolute', left: 44, top: 14, width: 112, height: 110, borderRadius: 999, backgroundColor: p.halo }} />
          <Confetti color={HOME.yellow} width={8} height={8} style={{ left: 20, top: 26 }} delay={300} driftDelay={800} />
          <Confetti color={HOME.mint} width={7} height={11} style={{ left: 34, top: 84 }} delay={400} driftDelay={1200} />
          <Confetti color={HOME.rose} width={6} height={10} style={{ right: 22, top: 18 }} delay={500} driftDelay={400} />
          <Confetti color={HOME.purple} width={8} height={8} round style={{ right: 30, top: 78 }} delay={600} driftDelay={1600} />
          <Bob style={{ position: 'absolute', left: 42, top: 0 }}>
            <Image source={images.trophy} contentFit="contain" style={{ width: 116, height: 120 }} accessibilityLabel={t('hero.pose.trophy')} />
          </Bob>
        </View>
        <View accessible accessibilityLabel={stars === 1 ? t('rate.gave1') : t('rate.gave', { n: stars })} style={{ marginTop: 8, flexDirection: 'row', gap: 2 }}>
          {[1, 2, 3, 4, 5].map((i, k) => (
            <Pop key={i} delay={150 + k * 80}>
              {i <= stars ? <FillIcon name="star" size={32} color={HOME.yellow} edge={p.starEdge} /> : <Icon name="star" size={32} color={p.starOff} />}
            </Pop>
          ))}
        </View>
        <Text variant="headline-md" weight="900" accessibilityRole="header" style={{ marginTop: 8, fontSize: 26, lineHeight: 34, color: p.text, textAlign: 'center' }}>
          {t('rate.high.title')}
        </Text>
        <Text variant="body-md" style={{ marginTop: 6, fontSize: 15, lineHeight: 22, color: p.sub, textAlign: 'center' }}>
          {t(play ? 'rate.high.subPlay' : 'rate.high.subApple')}
        </Text>
        <View style={{ alignSelf: 'stretch', marginTop: 18 }}>
          <SheetButton label={t(play ? 'rate.high.ctaPlay' : 'rate.high.ctaApple')} iconFirst filledStar shine onPress={rate} />
        </View>
        <QuietLink label={t('rate.later')} onPress={notNow} />
      </View>
    );
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Animated.View entering={calm ? undefined : FadeIn.duration(200)} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('rate.notNow')} onPress={onScrim} style={{ flex: 1, backgroundColor: p.scrim }} />
      </Animated.View>
      <Animated.View
        accessibilityViewIsModal
        entering={calm ? undefined : FadeInDown.duration(450).springify().damping(18).stiffness(170)}
        style={{ borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: p.card, paddingTop: 10, paddingHorizontal: 20, paddingBottom: 24 + insets.bottom }}
      >
        <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 999, backgroundColor: p.grab }} />
        <Animated.View key={step} entering={calm ? undefined : FadeIn.duration(220)}>
          {body()}
        </Animated.View>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}
