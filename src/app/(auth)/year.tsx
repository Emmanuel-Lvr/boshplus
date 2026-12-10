import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { Pressable, View, type ViewInstance } from 'react-native';

import { images } from '@/assets';
import { K, kp, Ms, T } from '@/components/kit';
import { Moves } from '@/components/onboarding/introMotion';
import { useSetupFx } from '@/components/setup/fx';
import { FAMILY_COLOUR } from '@/components/setup/SetupCard';
import { LaterNote, SetupFrame } from '@/components/setup/SetupFrame';
import { nextJourneyRoute, yearGroups } from '@/data/onboarding';
import { useT } from '@/i18n';
import { useOnboardingStore } from '@/store/onboarding';

/** A year as a ticket: picking it tears the stub off, and the year goes into the card's header. */
function Ticket({ id, label, sub, index, on, colour }: { id: string; label: string; sub: string; index: number; on: boolean; colour: string }) {
  const fx = useSetupFx();
  const p = kp();
  const ref = useRef<ViewInstance>(null);
  const beat = on ? (fx?.beat ?? 0) : 0;
  const bg = p.card;

  const pick = () => {
    const s = useOnboardingStore.getState();
    const first = !s.earnedSteps.includes('year');
    s.setYear(id);
    s.earn('year');
    fx?.fly({ from: ref, to: 'status', look: { text: label.replace(/\D/g, '') || label, size: 44, bg: colour }, earned: first, emote: ['confirmation_number', K.violet] });
  };

  const stub = (
    <View style={{ width: 36, height: 64, borderTopRightRadius: 14, borderBottomRightRadius: 14, borderLeftWidth: 2, borderStyle: 'dashed', borderLeftColor: on ? 'rgba(255,255,255,0.5)' : p.line, backgroundColor: on ? colour : p.card, alignItems: 'center', justifyContent: 'center' }}>
      <Ms name="confirmation_number" size={18} color={on ? '#ffffff' : p.mute} />
    </View>
  );

  return (
    <Moves frames={{ y: [22, 0], opacity: [0, 1] }} duration={600} delay={550 + index * 80} style={{ flex: 1 }}>
      <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${label}, ${sub}`} onPress={pick} style={{ flexDirection: 'row' }}>
        <Moves frames={{ scale: [0.9, 1.04, 1] }} duration={400} trigger={beat} style={{ flex: 1 }}>
          <View ref={ref} collapsable={false} style={{ height: 64, borderTopLeftRadius: 14, borderBottomLeftRadius: 14, borderTopRightRadius: on ? 14 : 0, borderBottomRightRadius: on ? 14 : 0, backgroundColor: on ? colour : p.card, borderWidth: on ? 0 : 2, borderRightWidth: 0, borderColor: p.line, alignItems: 'center', justifyContent: 'center', gap: 1, boxShadow: on ? `0 3px 0 0 ${K.violetEdge}` : undefined }}>
            <T k="b" size={17} lh={22} w="900" color={on ? '#ffffff' : p.text}>
              {label}
            </T>
            <T k="sm" size={12} lh={15} w="700" color={on ? 'rgba(255,255,255,0.85)' : p.sub}>
              {sub}
            </T>
          </View>
        </Moves>
        {on ? (
          <Moves key={beat} frames={{ rotate: [0, 12, 48], x: [0, 3, 34], y: [0, -3, 150], opacity: [1, 1, 0] }} at={[0, 0.25, 1]} origin="top left" duration={900} ease="in" trigger={beat} style={{ position: 'absolute', right: 0, top: 0 }}>
            {stub}
          </Moves>
        ) : (
          stub
        )}
        <View style={{ position: 'absolute', left: -7, top: 25, width: 14, height: 14, borderRadius: 7, backgroundColor: bg }} />
      </Pressable>
    </Moves>
  );
}

/** Setup (HND, BTS): which year. */
export default function YearScreen() {
  const router = useRouter();
  const t = useT();
  const family = useOnboardingStore((s) => s.family);
  const year = useOnboardingStore((s) => s.year);
  const paid = useOnboardingStore((s) => s.earnedSteps.includes('year'));
  // GCE has no year step, so this screen only ever shows the group of the chosen family.
  const fam = family === 'bts' ? 'bts' : 'hnd';
  const group = yearGroups[fam];

  return (
    <SetupFrame
      step="year"
      pose={images.thinking}
      eyebrow={t('setup.year.eyebrow')}
      xp={!paid}
      title={[t('setup.year.t1'), t('setup.year.t2')]}
      body={t('setup.year.body')}
      active="status"
      cta={{ label: t('setup.continue'), offLabel: t('setup.year.off'), on: year !== null, onPress: () => router.push(nextJourneyRoute('year', { family, level: null, status: null }) as never) }}
    >
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 4 }}>
        {group.years.map((y, i) => (
          <Ticket key={y.id} id={y.id} label={y.label} sub={t(i === 0 ? 'setup.year.first' : 'setup.year.last')} index={i} on={year === y.id} colour={FAMILY_COLOUR[fam]} />
        ))}
      </View>
      <LaterNote>{t('setup.later')}</LaterNote>
    </SetupFrame>
  );
}
