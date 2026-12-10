import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { Image } from 'expo-image';
import { Pressable, View, type ViewInstance } from 'react-native';

import { images } from '@/assets';
import { K, kp, T } from '@/components/kit';
import { Moves, type Frames } from '@/components/onboarding/introMotion';
import { useSetupFx } from '@/components/setup/fx';
import { ICON_ART } from '@/components/ui/ArtIcon';
import { LaterNote, OllieSays, SetupFrame } from '@/components/setup/SetupFrame';
import { levelStatuses, nextJourneyRoute, type LevelStatus } from '@/data/onboarding';
import { useT, type StringKey } from '@/i18n';
import { useOnboardingStore } from '@/store/onboarding';

/** Each choice's icon has its own little move when picked: the arrow climbs, replay spins back, the rocket launches, the trophy flares. */
const MOVE: Record<LevelStatus, { frames: Frames; at?: number[]; duration: number }> = {
  preparing: { frames: { x: [0, 7, 7, 0], y: [0, -9, -9, 0], scale: [1, 1.2, 1.2, 1] }, at: [0, 0.35, 0.6, 1], duration: 800 },
  retaking: { frames: { rotate: [0, -720] }, duration: 800 },
  starting: { frames: { y: [0, 4, -60, 36, 0], opacity: [1, 1, 0, 0, 1] }, at: [0, 0.18, 0.55, 0.56, 1], duration: 1000 },
  completed: { frames: { scale: [1, 1.3, 1.1, 1], rotate: [0, -12, 8, 0] }, at: [0, 0.3, 0.6, 1], duration: 800 },
};
const TILE: Record<LevelStatus, [string, string]> = { preparing: ['#dee0ff', '#183ce6'], retaking: ['#ffe3ef', '#a3174f'], starting: ['#fff1c7', '#775a00'], completed: ['#dff6e9', '#0f6b3a'] };

const ART = { preparing: ICON_ART['stage-preparing'], retaking: ICON_ART['stage-retaking'], starting: ICON_ART['stage-starting'], completed: ICON_ART['stage-completed'] } as const;

function StatusTile({ id, index, on }: { id: LevelStatus; index: number; on: boolean }) {
  const t = useT();
  const fx = useSetupFx();
  const p = kp();
  const ref = useRef<ViewInstance>(null);
  const beat = on ? (fx?.beat ?? 0) : 0;
  const move = MOVE[id];

  const pick = () => {
    const s = useOnboardingStore.getState();
    const first = !s.earnedSteps.includes('status');
    s.setStatus(id);
    s.earn('status');
    fx?.fly({ from: ref, to: 'status', look: { source: ART[id], size: 40 }, earned: first, emote: ['ui-sparkles', '#ff5d8f'] });
  };

  return (
    <Moves frames={{ y: [22, 0], opacity: [0, 1] }} duration={600} delay={550 + index * 60} style={{ flexBasis: '47%', flexGrow: 1 }}>
      <Moves frames={{ scale: [0.86, 1.05, 1] }} duration={400} trigger={beat}>
        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ checked: on }}
          accessibilityLabel={`${t(`setup.status.${id}.title` as StringKey)}. ${t(`setup.status.${id}.body` as StringKey)}`}
          onPress={pick}
          style={{ minHeight: 108, borderRadius: 20, padding: 12, gap: 6, backgroundColor: on ? K.violet : p.card, borderWidth: 2, borderColor: on ? K.violet : p.line, boxShadow: `0 4px 0 0 ${on ? K.violetEdge : p.line}`, overflow: 'hidden' }}
        >
          <View ref={ref} collapsable={false} style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: on ? 'rgba(255,255,255,0.2)' : TILE[id][0], alignItems: 'center', justifyContent: 'center' }}>
            <Moves frames={move.frames} at={move.at} duration={move.duration} trigger={beat}>
              <Image source={ART[id]} contentFit="contain" style={{ width: 30, height: 30 }} accessible={false} />
            </Moves>
            {id === 'starting' && beat ? (
              <>
                <Moves key={`l${beat}`} frames={{ opacity: [0, 0.95, 0], scale: [0.2, 1, 1.5], x: [0, -12, -30], y: [0, -3, -8] }} at={[0, 0.3, 1]} duration={700} delay={250} style={{ position: 'absolute', left: 4, bottom: -4, width: 12, height: 12, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.85)' }} />
                <Moves key={`r${beat}`} frames={{ opacity: [0, 0.95, 0], scale: [0.2, 1, 1.5], x: [0, 12, 30], y: [0, -3, -8] }} at={[0, 0.3, 1]} duration={700} delay={250} style={{ position: 'absolute', right: 4, bottom: -4, width: 12, height: 12, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.85)' }} />
              </>
            ) : null}
          </View>
          <T k="b" size={15} lh={19} w="900" color={on ? '#ffffff' : p.text}>
            {t(`setup.status.${id}.title` as StringKey)}
          </T>
          <T k="sm" size={12} lh={15} color={on ? '#efe9ff' : p.sub}>
            {t(`setup.status.${id}.body` as StringKey)}
          </T>
        </Pressable>
      </Moves>
    </Moves>
  );
}

/** Setup (A Level): where the student is. The answer goes into the card's header, and Ollie answers it. */
export default function LevelStatusScreen() {
  const router = useRouter();
  const t = useT();
  const status = useOnboardingStore((s) => s.status);
  const paid = useOnboardingStore((s) => s.earnedSteps.includes('status'));

  return (
    <SetupFrame
      step="status"
      pose={images.wave}
      eyebrow={t('setup.status.eyebrow')}
      xp={!paid}
      title={[t('setup.status.t1'), t('setup.status.t2')]}
      active="status"
      cta={{ label: t('setup.continue'), offLabel: t('setup.pickOne'), on: status !== null, onPress: () => router.push(nextJourneyRoute('status', { family: 'gce', level: 'a', status }) as never) }}
    >
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>
        {levelStatuses.map((st, i) => (
          <StatusTile key={st.id} id={st.id} index={i} on={status === st.id} />
        ))}
      </View>
      {status ? <StatusReply status={status} /> : null}
      <LaterNote>{t('setup.later')}</LaterNote>
    </SetupFrame>
  );
}

/** Ollie's answer to the choice, typed in word by word each time the choice changes. */
function StatusReply({ status }: { status: LevelStatus }) {
  const t = useT();
  const fx = useSetupFx();
  return <OllieSays text={t(`setup.status.${status}.say` as StringKey)} beat={fx?.beat ?? 0} />;
}
