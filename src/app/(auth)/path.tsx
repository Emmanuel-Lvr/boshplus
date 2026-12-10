import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { Pressable, View, type ViewInstance } from 'react-native';

import { images } from '@/assets';
import { kp, Ms, T } from '@/components/kit';
import { FAMILY_LOGO } from '@/components/onboarding/boardLogos';
import { Moves, POP } from '@/components/onboarding/introMotion';
import { useSetupFx } from '@/components/setup/fx';
import { FAMILY_ART, FAMILY_COLOUR } from '@/components/setup/SetupCard';
import { LaterNote, SetupFrame } from '@/components/setup/SetupFrame';
import { learningPaths, nextJourneyRoute, type ExamFamily } from '@/data/onboarding';
import { useT, type StringKey } from '@/i18n';
import { useOnboardingStore } from '@/store/onboarding';

/** One exam as a card dealt into the sheet: its picture (with the exam board's logo), name and a line. */
function PathRow({ id, index, on }: { id: ExamFamily; index: number; on: boolean }) {
  const t = useT();
  const fx = useSetupFx();
  const p = kp();
  const pic = useRef<ViewInstance>(null);
  const colour = FAMILY_COLOUR[id];
  const beat = on ? (fx?.beat ?? 0) : 0;
  const logo = FAMILY_LOGO[id];
  const title = t(`setup.path.${id}.title` as StringKey);
  const body = t(`setup.path.${id}.body` as StringKey);

  const pick = () => {
    const s = useOnboardingStore.getState();
    const first = !s.earnedSteps.includes('path');
    s.setFamily(id);
    s.earn('path');
    fx?.fly({ from: pic, to: 'exam', look: { source: FAMILY_ART[id], size: 54 }, earned: first, emote: ['lightbulb', '#e0a000'] });
  };

  return (
    <Moves frames={{ x: [150, -6, 0], rotate: [9, -1, 0], opacity: [0, 1, 1] }} at={[0, 0.7, 1]} duration={700} delay={500 + index * 90}>
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ checked: on }}
        accessibilityLabel={`${title}. ${body}`}
        onPress={pick}
        style={{ minHeight: 78, borderRadius: 20, paddingVertical: 10, paddingLeft: 10, paddingRight: 14, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: on ? p.halo : p.card, borderWidth: 2, borderColor: on ? colour : p.line, boxShadow: `0 4px 0 0 ${on ? `${colour}55` : p.line}`, overflow: 'hidden' }}
      >
        {beat ? <Moves key={beat} frames={{ scale: [0.3, 0.4, 2.6], opacity: [0, 0.6, 0] }} at={[0, 0.05, 1]} duration={700} pointerEvents="none" style={{ position: 'absolute', left: 6, top: 6, width: 64, height: 64, borderRadius: 32, backgroundColor: `${colour}44` }} /> : null}
        <View ref={pic} collapsable={false}>
          <Moves frames={{ scale: [0.86, 1.05, 1] }} duration={400} trigger={beat}>
            <Image source={FAMILY_ART[id]} contentFit="contain" style={{ width: 54, height: 54 }} />
          </Moves>
          <Image source={logo.source} contentFit="contain" accessibilityLabel={logo.label} style={{ position: 'absolute', right: -4, bottom: -4, width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: p.card, backgroundColor: '#ffffff' }} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <T k="b" size={16} lh={21} w="900">
              {title}
            </T>
            {id === 'gce' ? (
              <View style={{ height: 18, paddingHorizontal: 7, borderRadius: 9, backgroundColor: p.goldBg, justifyContent: 'center' }}>
                <T k="tag" size={10} lh={13} w="900" color={p.goldInk}>
                  {t('setup.path.popular')}
                </T>
              </View>
            ) : null}
          </View>
          <T k="sm" color={p.sub}>
            {body}
          </T>
        </View>
        <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: on ? colour : p.field, backgroundColor: on ? colour : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {on ? (
            <Moves frames={POP} duration={350}>
              <Ms name="check" size={18} color="#ffffff" />
            </Moves>
          ) : null}
        </View>
      </Pressable>
    </Moves>
  );
}

/** Setup: which exam. The answer paints the card's header in the exam's colour and decides the branch that follows. */
export default function LearningPathScreen() {
  const router = useRouter();
  const t = useT();
  const family = useOnboardingStore((s) => s.family);
  const paid = useOnboardingStore((s) => s.earnedSteps.includes('path'));

  return (
    <SetupFrame
      step="path"
      pose={images.thinking}
      eyebrow={t('setup.path.eyebrow')}
      xp={!paid}
      title={[t('setup.path.t1'), t('setup.path.t2')]}
      active="exam"
      cta={{ label: t('setup.continue'), offLabel: t('setup.path.off'), on: family !== null, onPress: () => router.push(nextJourneyRoute('path', { family, level: null, status: null }) as never) }}
    >
      <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
        {learningPaths.map((path, i) => (
          <PathRow key={path.id} id={path.id} index={i} on={family === path.id} />
        ))}
      </View>
      <LaterNote>{t('setup.later')}</LaterNote>
    </SetupFrame>
  );
}
