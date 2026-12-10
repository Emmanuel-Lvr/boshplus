import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { onboardingArt } from '@/assets';
import { K, kp, Ms, T } from '@/components/kit';
import { INTRO_ROUTE, IntroFrame, IntroHeading, introLook, useIntroNav } from '@/components/onboarding/IntroFrame';
import { Breathing, HOP, Moves, POP } from '@/components/onboarding/introMotion';
import { ICON_ART } from '@/components/ui/ArtIcon';
import { GameIcon } from '@/components/ui/GameIcon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';

const OLLIE_H = 184;
/** The dotted trail between the stages: a dot every 16 points along the curve, and how far along it each dot sits (0 to 1). */
const TRAIL: [number, number, number][] = [
  [90, 66, 0], [105, 69, 0.04], [120, 74, 0.07], [135, 82, 0.11], [147, 92, 0.14], [157, 104, 0.18], [167, 117, 0.21], [176, 130, 0.25], [188, 141, 0.29], [199, 152, 0.32],
  [211, 163, 0.36], [222, 175, 0.39], [232, 187, 0.43], [240, 201, 0.46], [239, 216, 0.5], [228, 229, 0.53], [217, 240, 0.57], [206, 251, 0.61], [194, 262, 0.64], [183, 274, 0.68],
  [174, 287, 0.71], [170, 302, 0.75], [179, 315, 0.78], [192, 324, 0.82], [207, 331, 0.86], [221, 337, 0.89], [236, 343, 0.93], [251, 350, 0.96], [265, 357, 1],
];
const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];
const RAY_COLOURS = [K.xp, K.mint, K.blue, K.orange];
const GREEN = '#22c55e';
const GREEN_EDGE = '#15803d';
const BLUE_EDGE = '#2741d9';

/** A round stage on the path, with the lip under it like a game button. */
function Stage({ left, top, size = 60, bg, edge, delay, children }: { left: number; top: number; size?: number; bg: string; edge: string; delay: number; children: ReactNode }) {
  return (
    <Moves frames={POP} duration={450} delay={delay} style={{ position: 'absolute', left, top, zIndex: 2 }}>
      <View style={{ width: size, height: size, borderRadius: size, backgroundColor: bg, boxShadow: `0 5px 0 0 ${edge}`, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
    </Moves>
  );
}

/** Intro 2 of 6: lessons sit on a quest path. Tapping the glowing stage finishes it: XP flies to the unit card and the next stage unlocks. */
export default function IntroPathScreen() {
  const t = useT();
  const nav = useIntroNav({});
  const p = kp();
  const look = introLook('path');
  const [taps, setTaps] = useState(0);
  const started = taps % 2 === 1;

  const tap = () => {
    if (started) {
      haptic.select();
      playSound('unpick');
    } else {
      haptic.success();
      playSound('reward');
    }
    setTaps((n) => n + 1);
  };

  const board = (
    <>
      {TRAIL.map(([x, y, f]) => (
        <Moves key={`${x}-${y}`} frames={{ scale: [0, 1.4, 1], opacity: [0, 1, 1] }} duration={260} delay={450 + f * 1900} pointerEvents="none" style={{ position: 'absolute', left: x - 3, top: y - 3, width: 6, height: 6, borderRadius: 3, backgroundColor: p.card, zIndex: 1 }} />
      ))}

      <Moves frames={POP} duration={500} delay={250} origin="top right" style={{ position: 'absolute', right: 16, top: 10, width: 156, zIndex: 3 }}>
        <View style={{ backgroundColor: p.card, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, boxShadow: '0 6px 16px rgba(20,20,43,0.10)' }}>
          <T k="tag" size={11} lh={14} w="900" color={look.accent} maxFontSizeMultiplier={1.1}>
            {t('intro.pathUnit')}
          </T>
          <T k="b" size={15} lh={19} w="900" maxFontSizeMultiplier={1.1}>
            {t('intro.pathUnitTitle')}
          </T>
          <View style={{ height: 6, marginTop: 6, borderRadius: 3, backgroundColor: p.track, overflow: 'hidden' }}>
            <Moves
              key={started ? 'on' : 'off'}
              frames={{ scaleX: started ? [0.4, 0.66, 0.6] : [0, 0.4] }}
              at={started ? [0, 0.75, 1] : undefined}
              duration={started ? 900 : 700}
              delay={started ? 750 : 600}
              origin="left"
              style={{ flex: 1, borderRadius: 3, backgroundColor: GREEN }}
            />
          </View>
          <Moves frames={{ scale: [1, 1.22, 1] }} duration={450} trigger={started ? 1 : 0} delay={800} origin="left">
            <T k="sm" size={11} lh={15} w="800" color={p.sub} style={{ marginTop: 3 }} maxFontSizeMultiplier={1.1}>
              {t('intro.pathStagesDone', { n: started ? 3 : 2 })}
            </T>
          </Moves>
        </View>
      </Moves>

      <Stage left={60} top={36} bg={GREEN} edge={GREEN_EDGE} delay={500}>
        <Ms name="check" size={30} color="#ffffff" fill />
      </Stage>
      <Stage left={150} top={104} bg={GREEN} edge={GREEN_EDGE} delay={950}>
        <Ms name="check" size={30} color="#ffffff" fill />
      </Stage>

      {/* The stage to try: a ring keeps pulsing until it is tapped. */}
      {!started ? (
        <Moves frames={{ scale: [1, 1.7], opacity: [0.6, 0] }} duration={1500} delay={1900} loop pointerEvents="none" style={{ position: 'absolute', left: 210, top: 184, width: 68, height: 68, borderRadius: 34, backgroundColor: 'rgba(61,90,254,0.35)', zIndex: 2 }} />
      ) : null}
      <Moves frames={POP} duration={500} delay={1300} style={{ position: 'absolute', left: 210, top: 184, zIndex: 3 }}>
        <Moves frames={{ scale: [1, 0.82, 1.12, 1] }} duration={450} trigger={taps}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('intro.pathStart')}
            accessibilityState={{ checked: started }}
            onPress={tap}
            style={{ width: 68, height: 68, borderRadius: 34, backgroundColor: started ? GREEN : K.blue, boxShadow: `0 6px 0 0 ${started ? GREEN_EDGE : BLUE_EDGE}`, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ms name={started ? 'check' : 'play_arrow'} size={34} color="#ffffff" fill />
          </Pressable>
        </Moves>
      </Moves>

      {started ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 244, top: 218, width: 0, height: 0, zIndex: 4 }}>
          {RAYS.map((a, i) => (
            <View key={a} style={{ position: 'absolute', left: 0, top: 0, transform: [{ rotate: `${a}deg` }] }}>
              <Moves frames={{ y: [-20, -52], scaleY: [0.3, 1], opacity: [1, 0] }} duration={600} style={{ position: 'absolute', left: -3, top: -8, width: 6, height: 16, borderRadius: 3, backgroundColor: RAY_COLOURS[i % 4] }} />
            </View>
          ))}
          {/* The XP coin flies from the stage up to the unit card. */}
          <Moves frames={{ x: [0, -10, 40], y: [0, -120, -176], scale: [0.6, 1.3, 0.5], opacity: [1, 1, 0] }} at={[0, 0.55, 1]} duration={950} delay={100} style={{ position: 'absolute', left: -17, top: -17 }}>
            <Image source={ICON_ART['ui-xp']} contentFit="contain" style={{ width: 34, height: 34 }} />
          </Moves>
        </View>
      ) : null}

      <Moves frames={POP} duration={400} delay={1550} style={{ position: 'absolute', left: 218, top: 142, zIndex: 4 }}>
        <Moves frames={{ y: [0, -4, 0] }} duration={2000} delay={2100} loop ease="inOut">
          <Moves frames={{ scale: [0.6, 1.22, 1] }} duration={450} trigger={taps} origin="left">
            <View style={{ height: 32, paddingLeft: 4, paddingRight: 10, borderRadius: 10, backgroundColor: K.ink, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <GameIcon name="bolt" size={22} />
              <T k="lbl" size={12} lh={16} color="#ffffff" maxFontSizeMultiplier={1}>
                {started ? `+10 XP · ${t('intro.pathDone')}` : t('intro.pathTap')}
              </T>
            </View>
          </Moves>
        </Moves>
      </Moves>

      {/* The next stage: its lock wobbles off and it turns into a play button. */}
      <Stage left={140} top={270} bg={started ? K.blue : p.card} edge={started ? BLUE_EDGE : p.line} delay={1650}>
        {started ? (
          <Moves frames={POP} duration={400} delay={900}>
            <Ms name="play_arrow" size={30} color="#ffffff" fill />
          </Moves>
        ) : null}
        {started ? (
          <Moves
            frames={{ rotate: [0, -16, 14, -8, 24], x: [0, 0, 0, 0, 16], y: [0, 0, 0, 0, -50], opacity: [0.75, 0.75, 0.75, 0.75, 0] }}
            at={[0, 0.14, 0.28, 0.42, 1]}
            duration={900}
            ease="in"
            style={{ position: 'absolute', left: 15, top: 15 }}
          >
            <Image source={ICON_ART['ui-lock']} contentFit="contain" style={{ width: 30, height: 30 }} accessibilityLabel={t('intro.pathUnlocked')} />
          </Moves>
        ) : (
          <Image source={ICON_ART['ui-lock']} contentFit="contain" style={{ position: 'absolute', left: 15, top: 15, width: 30, height: 30, opacity: 0.75 }} accessibilityLabel={t('intro.stageLocked')} />
        )}
      </Stage>
      <Stage left={236} top={328} size={64} bg={p.card} edge={p.line} delay={2000}>
        <Image source={ICON_ART['level-boss']} contentFit="contain" style={{ width: 40, height: 40 }} accessibilityLabel={t('intro.boss')} />
      </Stage>

      <Moves frames={{ x: [-200, 0], opacity: [0, 1] }} duration={700} delay={350} style={{ position: 'absolute', left: 6, bottom: 40, zIndex: 2 }}>
        <Moves frames={HOP.frames} at={HOP.at} duration={650} trigger={started ? taps : 0} origin="bottom">
          <Breathing delay={1200}>
            <Image source={onboardingArt.path.source} contentFit="contain" style={{ width: OLLIE_H * onboardingArt.path.ratio, height: OLLIE_H }} accessibilityLabel={t('intro.pathArt')} />
          </Breathing>
        </Moves>
      </Moves>
    </>
  );

  return (
    <IntroFrame
      slide="path"
      {...nav}
      board={board}
      eyebrowArt={onboardingArt.map}
      eyebrow={t('intro.pathEyebrow')}
      title={<IntroHeading first={t('intro.pathTitle')} second={t('intro.pathAccent')} color={look.accent} />}
      body={t('intro.pathBody')}
      cta={t('intro.continue')}
      next={INTRO_ROUTE.tutor}
      nextColor={introLook('tutor').stage}
    />
  );
}
