import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { images, onboardingArt } from '@/assets';
import { K, kp, Ms, T } from '@/components/kit';
import { INTRO_ROUTE, IntroFrame, IntroHeading, introLook, useIntroNav } from '@/components/onboarding/IntroFrame';
import { Breathing, BOB, Moves, POP, useElapsed } from '@/components/onboarding/introMotion';
import { ICON_ART } from '@/components/ui/ArtIcon';
import type { StringKey } from '@/i18n';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';

const OLLIE_H = 166;
const TYPE_MS = 40;
const WORD_MS = 85;

/**
 * Three sample chats the student can flip between. The French one stays in French whatever the app language, because
 * it shows that Ollie answers in French.
 */
const TALKS: { label: StringKey | null; fixedLabel?: string; q: StringKey | string; a: StringKey | string; tip: StringKey | string }[] = [
  { label: 'intro.tutorMaths', q: 'intro.tutorMathsQ', a: 'intro.tutorMathsA', tip: 'intro.tutorMathsTip' },
  { label: 'intro.tutorBio', q: 'intro.tutorBioQ', a: 'intro.tutorBioA', tip: 'intro.tutorBioTip' },
  { label: null, fixedLabel: 'En français', q: 'Explique-moi la loi d’Ohm.', a: 'U = R × I. La tension est égale à la résistance multipliée par l’intensité du courant.', tip: 'Un exemple chiffré ?' },
];

/** When each part of the little chat happens, in milliseconds after the slide (or a new subject) starts. */
function timesFor(q: string, a: string) {
  const typed = 800 + q.length * TYPE_MS;
  const sent = typed + 350;
  const think = sent + 1100;
  return { sent, think, done: think + a.split(' ').length * WORD_MS + 250 };
}

/** Intro 3 of 6: Professor Ollie. The question types itself into the box, flies up, and Ollie answers word by word. */
export default function IntroTutorScreen() {
  const t = useT();
  const nav = useIntroNav({});
  const p = kp();
  const look = introLook('tutor');
  const [pick, setPick] = useState(0);
  const say = (s: string) => (s.startsWith('intro.') ? t(s as StringKey) : s);
  const talk = TALKS[pick];
  const q = say(talk.q);
  const a = say(talk.a);
  const when = timesFor(q, a);
  const e = useElapsed(when.done + 100, pick);

  const chars = Math.max(0, Math.min(q.length, Math.floor((e - 800) / TYPE_MS)));
  const typing = e >= 800 && e < when.sent;
  const words = a.split(' ');
  const shown = e < when.think ? 0 : Math.min(words.length, Math.floor((e - when.think) / WORD_MS) + 1);
  const talking = e >= when.think && e < when.done;
  const drafting = e < when.sent && chars > 0;
  const composer = drafting ? q.slice(0, chars) : t('intro.tutorAsk');

  const board = (
    <>
      <Moves
        frames={{ rotate: [-14, 5, -4, -2], scale: [0.85, 1.02, 1, 1], opacity: [0, 1, 1, 1] }}
        at={[0, 0.55, 0.8, 1]}
        duration={850}
        delay={200}
        origin="top"
        style={{ position: 'absolute', left: 20, top: 18, width: 300, zIndex: 2 }}
      >
        <View style={{ backgroundColor: p.card, borderRadius: 26, padding: 14, gap: 10, minHeight: 120, boxShadow: '0 16px 36px rgba(90,20,80,0.14)' }}>
          <View accessibilityRole="radiogroup" accessibilityLabel={t('intro.tutorTry')} style={{ flexDirection: 'row', gap: 6 }}>
            {TALKS.map((c, i) => {
              const on = i === pick;
              return (
                <Pressable
                  key={c.fixedLabel ?? c.label}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => {
                    if (on) return;
                    haptic.select();
                    playSound('pick');
                    setPick(i);
                  }}
                  style={{ height: 30, paddingHorizontal: 11, borderRadius: 999, justifyContent: 'center', backgroundColor: p.card, borderWidth: on ? 2 : 1.5, borderColor: on ? look.accent : p.line }}
                >
                  <T k="lbl" size={12} lh={16} w="900" maxFontSizeMultiplier={1.1}>
                    {c.label ? t(c.label) : c.fixedLabel}
                  </T>
                </Pressable>
              );
            })}
          </View>

          {e >= when.sent ? (
            <Moves key={`q${pick}`} frames={POP} duration={400} origin="bottom right" style={{ alignSelf: 'flex-end', maxWidth: 220 }}>
              <View style={{ backgroundColor: p.violetBg, borderRadius: 18, borderBottomRightRadius: 6, paddingHorizontal: 12, paddingVertical: 8 }}>
                <T k="b" size={14} lh={19} w="700">
                  {q}
                </T>
              </View>
            </Moves>
          ) : null}

          {e >= when.sent + 250 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Image source={images.tutorAvatar} contentFit="contain" style={{ width: 24, height: 24 }} />
              <T k="lbl" size={12} lh={16} w="900">
                {t('tutor.name')}
              </T>
              {e < when.think ? (
                <View accessible accessibilityLabel={t('intro.tutorThinking')} style={{ flexDirection: 'row', gap: 4, marginLeft: 4 }}>
                  {[0, 150, 300].map((d) => (
                    <Moves key={d} frames={{ y: [0, -4, 0, 0], opacity: [0.45, 1, 0.45, 0.45] }} at={[0, 0.3, 0.6, 1]} duration={1000} delay={d} loop style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: look.accent }} />
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}

          {shown > 0 ? (
            <View accessible accessibilityLabel={a} style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {words.slice(0, shown).map((w, i) => (
                <Moves key={`${pick}-${i}`} frames={{ y: [6, 0], opacity: [0, 1] }} duration={350} style={{ marginRight: 4 }}>
                  <T k="b" size={14} lh={20}>
                    {w}
                  </T>
                </Moves>
              ))}
            </View>
          ) : null}

          {e >= when.done ? (
            <Moves key={`tip${pick}`} frames={POP} duration={400} origin="left" style={{ alignSelf: 'flex-start' }}>
              <View style={{ height: 30, paddingLeft: 4, paddingRight: 10, borderRadius: 999, borderWidth: 1.5, borderColor: p.line, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <Image source={ICON_ART['explore-quiz']} contentFit="contain" style={{ width: 20, height: 20 }} />
                <T k="lbl" size={12} lh={16} w="900" color={p.violetInk} maxFontSizeMultiplier={1.1}>
                  {say(talk.tip)}
                </T>
              </View>
            </Moves>
          ) : null}
        </View>
      </Moves>

      {/* A picture of the question box, not a working one: the real tutor comes after sign-up. */}
      <Moves
        frames={{ y: [40, -4, 0], opacity: [0, 1, 1] }}
        at={[0, 0.7, 1]}
        duration={600}
        delay={500}
        style={{ position: 'absolute', left: 30, top: 316, width: 228, zIndex: 2, transform: [{ rotate: '1.5deg' }] }}
      >
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height: 50, borderRadius: 25, backgroundColor: p.card, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, boxShadow: '0 10px 24px rgba(90,20,80,0.12)' }}>
          <Image source={ICON_ART['ask-scan']} contentFit="contain" style={{ width: 30, height: 30 }} />
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', overflow: 'hidden', paddingLeft: 4 }}>
            <T k="b" size={14} lh={18} numberOfLines={1} ellipsizeMode="head" color={drafting ? p.text : p.mute} style={{ flexShrink: 1 }} maxFontSizeMultiplier={1}>
              {composer}
            </T>
            {typing ? <Moves frames={{ opacity: [1, 1, 0, 0] }} at={[0, 0.5, 0.51, 1]} duration={900} loop ease="linear" style={{ width: 2, height: 16, marginLeft: 1, backgroundColor: K.violet }} /> : null}
          </View>
          {typing ? (
            <View style={{ width: 34, height: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2.5 }}>
              {[0, 120, 240, 80].map((d, i) => (
                <Moves key={i} frames={{ scaleY: [0.35, 1, 0.35] }} duration={520} delay={d} loop ease="inOut" style={{ width: 3.5, height: 18, borderRadius: 2, backgroundColor: look.accent }} />
              ))}
            </View>
          ) : (
            <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: p.violetBg, alignItems: 'center', justifyContent: 'center' }}>
              <Ms name="mic" size={20} color={p.violetInk} />
            </View>
          )}
        </View>
      </Moves>

      {/* Scan a page: a laser line sweeps over the little page. */}
      <Moves frames={POP} duration={500} delay={900} style={{ position: 'absolute', right: 16, top: 10, zIndex: 3 }}>
        <Moves frames={BOB} duration={3300} delay={1400} loop ease="inOut">
          <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: p.card, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', transform: [{ rotate: '8deg' }], boxShadow: '0 6px 16px rgba(20,20,43,0.10)' }}>
            <Image source={ICON_ART['ask-scan']} contentFit="contain" style={{ width: 38, height: 38 }} accessibilityLabel={t('intro.tutorScan')} />
            <Moves frames={{ y: [-18, 18, -18] }} duration={2200} loop ease="inOut" style={{ position: 'absolute', left: 8, right: 8, height: 2, borderRadius: 1, backgroundColor: K.violet, boxShadow: `0 0 8px ${K.violet}` }} />
          </View>
        </Moves>
      </Moves>

      <Moves frames={{ x: [200, 0], opacity: [0, 1] }} duration={700} delay={400} style={{ position: 'absolute', right: 0, bottom: 30, zIndex: 4 }}>
        {/* While Ollie answers, he nods along. */}
        <Moves frames={{ scaleY: talking ? [1, 1.035, 1] : [1, 1, 1], rotate: talking ? [-1.5, 1.5, -1.5] : [0, 0, 0] }} duration={440} loop ease="inOut" origin="bottom">
          <Breathing delay={1200}>
            <Image source={onboardingArt.ask.source} contentFit="contain" style={{ width: OLLIE_H * onboardingArt.ask.ratio, height: OLLIE_H }} accessibilityLabel={t('intro.tutorArt')} />
          </Breathing>
        </Moves>
      </Moves>
    </>
  );

  return (
    <IntroFrame
      slide="tutor"
      {...nav}
      board={board}
      eyebrowArt={ICON_ART['ask-voice']}
      eyebrow={t('intro.tutorEyebrow')}
      title={<IntroHeading first={t('intro.tutorTitle')} second={t('intro.tutorAccent')} color={look.accent} />}
      body={t('intro.tutorBody')}
      cta={t('intro.continue')}
      next={INTRO_ROUTE.practise}
      nextColor={introLook('practise').stage}
    />
  );
}
