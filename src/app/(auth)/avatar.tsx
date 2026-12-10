import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { Pressable, View, type ViewInstance } from 'react-native';

import { AVATARS, avatarImage, DEFAULT_AVATAR, isAvatarId } from '@/avatars';
import { images } from '@/assets';
import { K, kp, Ms, T } from '@/components/kit';
import { Moves, POP } from '@/components/onboarding/introMotion';
import { useSetupFx } from '@/components/setup/fx';
import { SetupFrame } from '@/components/setup/SetupFrame';
import { ACCOUNT_ROUTE } from '@/data/onboarding';
import { useT, type StringKey } from '@/i18n';
import { useOnboardingStore } from '@/store/onboarding';

function AvatarChoice({ id, index, on }: { id: string; index: number; on: boolean }) {
  const t = useT();
  const fx = useSetupFx();
  const p = kp();
  const ref = useRef<ViewInstance>(null);
  const label = t(`avatar.${id}` as StringKey);
  const beat = on ? (fx?.beat ?? 0) : 0;

  const pick = () => {
    const s = useOnboardingStore.getState();
    const old = s.avatar;
    s.setAvatar(id);
    if (old && old !== id) fx?.drop({ at: 'avatar', look: { source: avatarImage(old), size: 60, round: true } });
    fx?.fly({ from: ref, to: 'avatar', look: { source: avatarImage(id), size: 66, round: true, bg: '#ffffff' }, earned: false, emote: ['photo_camera', K.violet] });
  };

  return (
    <Moves frames={{ y: [22, 0], opacity: [0, 1] }} duration={600} delay={550 + Math.min(index, 12) * 40} style={{ width: '25%', alignItems: 'center', paddingBottom: 12 }}>
      <Pressable accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ selected: on, checked: on }} onPress={pick} style={{ alignItems: 'center', gap: 5 }}>
        <Moves frames={{ scale: [0.86, 1.05, 1] }} duration={400} trigger={beat}>
          <View ref={ref} collapsable={false} style={{ width: 70, height: 70, borderRadius: 35, borderWidth: 3, borderColor: on ? K.violet : p.card, boxShadow: on ? '0 0 0 4px rgba(124,77,255,0.18)' : '0 4px 12px rgba(20,20,43,0.10)', overflow: 'hidden' }}>
            <Image source={avatarImage(id)} contentFit="cover" style={{ width: '100%', height: '100%' }} accessibilityIgnoresInvertColors />
          </View>
          {on ? (
            <Moves frames={POP} duration={350} delay={550} style={{ position: 'absolute', right: -4, bottom: -2, width: 24, height: 24, borderRadius: 12, backgroundColor: K.violet, borderWidth: 2, borderColor: p.card, alignItems: 'center', justifyContent: 'center' }}>
              <Ms name="check" size={16} color="#ffffff" />
            </Moves>
          ) : null}
        </Moves>
        <T k="sm" size={12} lh={15} w="800" color={on ? p.violetInk : p.sub} numberOfLines={1}>
          {label}
        </T>
      </Pressable>
    </Moves>
  );
}

/** Between personalisation and account creation: the picture the student will be known by. It flies into the card's circle. */
export default function AvatarScreen() {
  const router = useRouter();
  const t = useT();
  const saved = useOnboardingStore((s) => s.avatar);
  const current = isAvatarId(saved) ? saved : null;

  const next = () => {
    // Moving on without touching the grid keeps Ollie, and that is remembered too.
    useOnboardingStore.getState().setAvatar(current ?? DEFAULT_AVATAR);
    router.push(ACCOUNT_ROUTE as never);
  };

  return (
    <SetupFrame
      step="avatar"
      pose={images.wave}
      eyebrow={t('setup.avatar.eyebrow')}
      title={[t('setup.avatar.t1'), t('setup.avatar.t2')]}
      body={t('setup.avatar.body')}
      active="avatar"
      onSkip={next}
      cta={{ label: t('setup.continue'), on: true, onPress: next }}
    >
      <View accessibilityRole="radiogroup" accessibilityLabel={t('setup.avatar.eyebrow')} style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>
        {AVATARS.map((a, i) => (
          <AvatarChoice key={a.id} id={a.id} index={i} on={a.id === current} />
        ))}
      </View>
    </SetupFrame>
  );
}
