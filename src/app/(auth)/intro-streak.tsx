import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { images, onboardingArt } from '@/assets';
import { K, kp, T } from '@/components/kit';
import { IntroFrame, IntroHeading, introLook, Sticker, useIntroNav } from '@/components/onboarding/IntroFrame';
import { LAND, Moves } from '@/components/onboarding/introMotion';
import { ICON_ART } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';

const OLLIE_H = 188;
/** The sample week: the first four days done, today (Friday) waiting for a tap, the weekend still to come. */
const TODAY = 4;
/** The week card is 354 wide with 14 padding, so each of the 7 days gets this much room (4 points apart). */
const DAY_W = (354 - 28 - 6 * 4) / 7;
const FIRE = K.orange;
const CONFETTI = Array.from({ length: 14 }, (_, i) => ({ a: (i * 360) / 14 + 8, c: [K.orange, K.violet, K.mint, K.xp, '#f472b6', K.blue][i % 6], far: 34 + (i % 3) * 12 }));

/** Intro 6 of 6: the daily streak. A fuse lights up the week; tapping today sends a spark from the flame and the count rolls to 5. */
export default function IntroStreakScreen() {
  const t = useT();
  const nav = useIntroNav({ skip: false });
  const p = kp();
  const look = introLook('streak');
  const [done, setDone] = useState(false);
  const [n, setN] = useState(0);
  const letters = t('intro.streakWeek').split('');

  const tapToday = () => {
    if (done) {
      haptic.select();
      playSound('unpick');
    } else {
      haptic.success();
      playSound('streak');
    }
    setDone((d) => !d);
    setN((k) => k + 1);
  };

  const board = (
    <>
      <Moves frames={LAND.frames} at={LAND.at} duration={950} delay={200} origin="bottom" style={{ position: 'absolute', left: 0, right: 0, top: 8, alignItems: 'center', zIndex: 2 }}>
        <Moves frames={{ scaleY: [1, 1.035, 0.985, 1.02, 1], rotate: [0, -1, 1, -0.5, 0] }} duration={1400} delay={1200} loop ease="inOut" origin="bottom">
          <Image source={onboardingArt.streak.source} contentFit="contain" style={{ width: OLLIE_H * onboardingArt.streak.ratio, height: OLLIE_H }} accessibilityLabel={t('intro.streakArt')} />
        </Moves>
      </Moves>

      <Moves frames={{ y: [40, -4, 0], opacity: [0, 1, 1] }} at={[0, 0.7, 1]} duration={600} delay={450} style={{ position: 'absolute', left: 18, right: 18, top: 206, zIndex: 3 }}>
        <View style={{ backgroundColor: p.card, borderRadius: 24, padding: 14, gap: 10, boxShadow: '0 16px 36px rgba(120,50,10,0.14)' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Image source={images.streak} contentFit="contain" style={{ width: 34, height: 34 }} />
              <View accessible accessibilityLabel={`${done ? 5 : 4} ${t('intro.streakDays')}`}>
                {/* An odometer: 4 rolls up to 5. */}
                <View style={{ height: 26, overflow: 'hidden' }}>
                  <Moves frames={{ y: done ? [0, -30, -26] : [-26, 4, 0] }} at={[0, 0.7, 1]} duration={550} delay={done ? 800 : 0} trigger={n}>
                    <T k="h1" size={24} lh={26} w="900" style={{ height: 26 }}>
                      4
                    </T>
                    <T k="h1" size={24} lh={26} w="900" style={{ height: 26 }}>
                      5
                    </T>
                  </Moves>
                </View>
                <T k="tag" size={11} lh={14} w="900" color={p.sub} maxFontSizeMultiplier={1.1}>
                  {t('intro.streakDays')}
                </T>
              </View>
            </View>
            <Moves frames={{ scale: [0.6, 1.22, 1] }} duration={450} trigger={n} delay={done ? 700 : 0}>
              <View style={{ height: 26, paddingHorizontal: 10, borderRadius: 999, justifyContent: 'center', backgroundColor: done ? p.mintBg : p.orangeBg }}>
                <T k="tag" size={11} lh={14} w="900" color={done ? p.mintInk : p.orangeInk} maxFontSizeMultiplier={1.1}>
                  {done ? t('intro.streakDone') : t('intro.streakTap')}
                </T>
              </View>
            </Moves>
          </View>

          <View style={{ flexDirection: 'row', gap: 4 }}>
            {/* The fuse: a line that burns from Monday to today, lighting each day as it passes. */}
            <Moves frames={{ scaleX: [0, 1] }} duration={1100} delay={950} ease="linear" origin="left" pointerEvents="none" style={{ position: 'absolute', left: DAY_W / 2, top: 33, width: TODAY * (DAY_W + 4), height: 4, borderRadius: 2, backgroundColor: '#ffb15c' }} />
            {letters.map((l, i) => {
              const past = i < TODAY;
              const today = i === TODAY;
              const lit = past || (today && done);
              const circle = (
                <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: lit ? 'rgba(255,138,61,0.22)' : p.track, borderWidth: today && !done ? 2 : 0, borderStyle: 'dashed', borderColor: FIRE, alignItems: 'center', justifyContent: 'center' }}>
                  {lit ? <Image source={ICON_ART['ui-streak']} contentFit="contain" style={{ width: 26, height: 26 }} accessible={false} /> : null}
                </View>
              );
              return (
                <View key={`${l}-${i}`} style={{ width: DAY_W, alignItems: 'center', gap: 3 }}>
                  <T k="sm" size={11} lh={15} w="800" color={p.mute} maxFontSizeMultiplier={1}>
                    {l}
                  </T>
                  {past ? (
                    <Moves frames={{ scale: [0.4, 1.25, 1], opacity: [0.3, 1, 1] }} duration={450} delay={1000 + i * 300}>
                      {circle}
                    </Moves>
                  ) : today ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={done ? t('intro.streakStudied') : t('intro.streakMark')} accessibilityState={{ checked: done }} onPress={tapToday} hitSlop={6}>
                      {done ? (
                        <Moves key={n} frames={{ scale: [0.3, 0.3, 1.3, 1] }} at={[0, 0.55, 0.8, 1]} duration={1150}>
                          {circle}
                        </Moves>
                      ) : (
                        <Moves frames={{ rotate: [0, 360] }} duration={8000} loop ease="linear">
                          {circle}
                        </Moves>
                      )}
                      {done ? (
                        <View pointerEvents="none" style={{ position: 'absolute', left: 17, top: 17, width: 0, height: 0 }}>
                          {/* A spark flies from the flame to today, then today catches fire with a ring and confetti. */}
                          <Moves key={`s${n}`} frames={{ x: [-47, -30, 0], y: [-195, -140, 0], scale: [0.6, 1.2, 0.7], opacity: [1, 1, 0] }} at={[0, 0.4, 1]} duration={750} ease="in" style={{ position: 'absolute', left: -13, top: -13 }}>
                            <Image source={images.streak} contentFit="contain" style={{ width: 26, height: 26 }} />
                          </Moves>
                          <Moves key={`r${n}`} frames={{ scale: [0.6, 1.3, 2], opacity: [0, 1, 0] }} duration={700} delay={700} style={{ position: 'absolute', left: -17, top: -17, width: 34, height: 34, borderRadius: 17, borderWidth: 3, borderColor: FIRE, opacity: 0 }} />
                          {CONFETTI.map((c) => (
                            <View key={`${n}-${c.a}`} style={{ position: 'absolute', left: 0, top: 0, transform: [{ rotate: `${c.a}deg` }] }}>
                              <Moves frames={{ y: [0, -c.far, -c.far - 8], rotate: [0, 180, 300], opacity: [1, 1, 0] }} at={[0, 0.6, 1]} duration={1000} delay={720} style={{ position: 'absolute', left: -3, top: -5, width: 6, height: 10, borderRadius: 2, backgroundColor: c.c, opacity: 0 }} />
                            </View>
                          ))}
                        </View>
                      ) : null}
                    </Pressable>
                  ) : (
                    circle
                  )}
                </View>
              );
            })}
          </View>
        </View>
      </Moves>

      <Sticker art={onboardingArt.party} label={t('intro.streakParty')} color={look.accent} rotate={-3} delay={1.9} bob={3.3} style={{ left: 14, top: 348 }} />
      <Sticker art={ICON_ART['alert-league']} label={t('intro.streakLeague')} color={look.accent} rotate={3} delay={2.05} bob={3.8} style={{ right: 14, top: 348 }} />
    </>
  );

  return (
    <IntroFrame
      slide="streak"
      {...nav}
      board={board}
      eyebrowArt={images.streak}
      eyebrow={t('intro.streakEyebrow')}
      title={<IntroHeading first={t('intro.streakTitle')} second={t('intro.streakAccent')} color={look.accent} />}
      body={t('intro.streakBody')}
      cta={t('intro.letsStart')}
      next="/(auth)/journey"
      nextColor={p.bg}
      below={
        <T k="sm" size={13} lh={18} color={p.mute} center>
          {t('intro.streakNext')}
        </T>
      }
    />
  );
}
