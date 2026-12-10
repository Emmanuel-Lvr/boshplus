import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { Pressable, View, type ViewInstance } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { images } from '@/assets';
import { K, kp, Ms, T } from '@/components/kit';
import { DrawStroke, Moves, POP } from '@/components/onboarding/introMotion';
import { useSetupFx } from '@/components/setup/fx';
import { LaterNote, OllieSays, SetupFrame } from '@/components/setup/SetupFrame';
import { nextJourneyRoute, type GceLevel } from '@/data/onboarding';
import { useT, type StringKey } from '@/i18n';
import { isDark } from '@/theme';
import { useOnboardingStore } from '@/store/onboarding';

const LEVELS: { id: GceLevel; letter: string; tile: string; ink: string }[] = [
  { id: 'o', letter: 'O', tile: '#ffe3ef', ink: '#a3174f' },
  { id: 'a', letter: 'A', tile: '#ece5ff', ink: '#4a1fc2' },
];

/** A tick that draws itself, one after another down the card, when the level is picked. */
function Tick({ on, delay, replay }: { on: boolean; delay: number; replay: number }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={9} fill={on ? K.violet : isDark() ? '#3a3460' : '#d9d4ec'} />
      {on ? <DrawStroke key={replay} d="M7.5 12.5l3 3L16.5 9" length={14} color="#ffffff" width={2.6} delay={delay} duration={350} /> : null}
    </Svg>
  );
}

function LevelCard({ level, index, on, dim }: { level: (typeof LEVELS)[number]; index: number; on: boolean; dim: boolean }) {
  const t = useT();
  const fx = useSetupFx();
  const p = kp();
  const tile = useRef<ViewInstance>(null);
  const beat = fx?.beat ?? 0;
  const points = [1, 2, 3].map((n) => t(`setup.level.${level.id}.p${n}` as StringKey));

  const pick = () => {
    const s = useOnboardingStore.getState();
    const first = !s.earnedSteps.includes('level');
    s.setLevel(level.id);
    s.earn('level');
    fx?.fly({ from: tile, to: 'level', look: { text: level.letter, size: 52, bg: K.violet }, earned: first, emote: ['auto_stories', K.violet] });
  };

  return (
    <Moves frames={{ y: [22, 0], opacity: [0, 1] }} duration={600} delay={550 + index * 80} style={{ flex: 1 }}>
      <Moves frames={on ? { y: [0, -8], scale: [1, 1.02], opacity: [1, 1] } : dim ? { y: [0, 6], scale: [1, 0.96], opacity: [1, 0.55] } : { y: [0, 0], scale: [1, 1], opacity: [1, 1] }} duration={450} trigger={beat}>
        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ checked: on }}
          accessibilityLabel={`${t(`setup.level.${level.id}` as StringKey)}, ${t(`setup.level.${level.id}.sub` as StringKey)}`}
          onPress={pick}
          style={{ borderRadius: 22, padding: 12, paddingTop: 14, gap: 8, backgroundColor: on ? p.halo : p.card, borderWidth: 2, borderColor: on ? K.violet : p.line, boxShadow: on ? '0 14px 26px rgba(124,77,255,0.20)' : `0 3px 0 0 ${p.line}` }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View ref={tile} collapsable={false}>
              <Moves frames={{ rotateY: [0, 360] }} perspective={500} duration={650} trigger={on ? beat : 0} style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: on ? K.violet : level.tile, alignItems: 'center', justifyContent: 'center' }}>
                <T k="h1" size={30} lh={36} w="900" color={on ? '#ffffff' : level.ink} maxFontSizeMultiplier={1}>
                  {level.letter}
                </T>
              </Moves>
            </View>
            <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: on ? K.violet : p.field, backgroundColor: on ? K.violet : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              {on ? (
                <Moves frames={POP} duration={350}>
                  <Ms name="check" size={18} color="#ffffff" />
                </Moves>
              ) : null}
            </View>
          </View>
          <T k="b" size={17} lh={22} w="900">
            {t(`setup.level.${level.id}` as StringKey)}
          </T>
          <T k="sm" w="700" color={p.sub} style={{ marginTop: -6 }}>
            {t(`setup.level.${level.id}.sub` as StringKey)}
          </T>
          <View style={{ gap: 5, paddingTop: 8, borderTopWidth: 1.5, borderTopColor: p.line, borderStyle: 'dashed' }}>
            {points.map((point, k) => (
              <View key={point} style={{ flexDirection: 'row', gap: 5 }}>
                <View style={{ paddingTop: 1 }}>
                  <Tick on={on} delay={750 + k * 180} replay={beat} />
                </View>
                <T k="sm" size={12} lh={16} color={p.text} style={{ flex: 1 }}>
                  {point}
                </T>
              </View>
            ))}
          </View>
        </Pressable>
      </Moves>
    </Moves>
  );
}

/** Setup (GCE): O Level or A Level. The letter flips and flies onto the card; the ticks on the chosen card draw themselves. */
export default function GceLevelScreen() {
  const router = useRouter();
  const t = useT();
  const level = useOnboardingStore((s) => s.level);
  const paid = useOnboardingStore((s) => s.earnedSteps.includes('level'));

  return (
    <SetupFrame
      step="level"
      pose={images.books}
      eyebrow={t('setup.level.eyebrow')}
      xp={!paid}
      title={[t('setup.level.t1'), t('setup.level.t2')]}
      active="level"
      cta={{ label: t('setup.continue'), offLabel: t('setup.level.off'), on: level !== null, onPress: () => router.push(nextJourneyRoute('level', { family: 'gce', level, status: null }) as never) }}
    >
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 10 }}>
        {LEVELS.map((l, i) => (
          <LevelCard key={l.id} level={l} index={i} on={level === l.id} dim={level !== null && level !== l.id} />
        ))}
      </View>
      {level === 'a' ? <OllieSays text={t('setup.level.a.say')} beat={0} /> : null}
      <LaterNote>{t('setup.later')}</LaterNote>
    </SetupFrame>
  );
}
