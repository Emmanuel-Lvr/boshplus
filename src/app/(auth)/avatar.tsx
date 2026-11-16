import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { AVATARS, DEFAULT_AVATAR, isAvatarId } from '@/avatars';
import { Col, K, KCard, KPill, Ms, Pop, T, kp } from '@/components/kit';
import { OnboardingScreen } from '@/components/onboarding/OnboardingScreen';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { ACCOUNT_ROUTE } from '@/data/onboarding';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useOnboardingStore } from '@/store/onboarding';

/** Between personalisation and account creation: the student picks the picture they will be known by. Professor Ollie until they choose. */
export default function AvatarScreen() {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const saved = useOnboardingStore((s) => s.avatar);
  const setAvatar = useOnboardingStore((s) => s.setAvatar);
  const current = isAvatarId(saved) ? saved : DEFAULT_AVATAR;

  const next = () => {
    // Moving on without touching the grid keeps Ollie, and that is remembered too.
    setAvatar(current);
    router.push(ACCOUNT_ROUTE as never);
  };

  return (
    <OnboardingScreen step="avatar" onContinue={next} onSkip={next}>
      <Col gap={14}>
        <Col gap={6}>
          <T k="h1" accessibilityRole="header">
            {t('avatar.title')}
          </T>
          <T k="b" color={p.sub}>
            {t('avatar.subtitle')}
          </T>
        </Col>

        <KCard style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <View accessibilityLiveRegion="polite" style={{ margin: 7, padding: 3, borderRadius: 999, borderWidth: 4, borderColor: K.blue }}>
            <StudentAvatar id={current} size={104} />
          </View>
          <Col gap={6} f1 style={{ alignItems: 'flex-start' }}>
            <T k="tag" color={p.primary}>
              Your picture
            </T>
            <T k="h2">{t(`avatar.${current}`)}</T>
            <KPill upper tone="grey" label={`${AVATARS.length} to choose from`} />
          </Col>
        </KCard>

        <View accessibilityRole="radiogroup" accessibilityLabel="Pictures" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {AVATARS.map((a) => {
            const on = a.id === current;
            const label = t(`avatar.${a.id}`);
            return (
              <Pressable
                key={a.id}
                accessibilityRole="radio"
                accessibilityLabel={label}
                accessibilityState={{ selected: on, checked: on }}
                onPress={() => {
                  haptic.tap();
                  setAvatar(a.id);
                }}
                style={{ flexBasis: '30%', flexGrow: 1, maxWidth: '33%', alignItems: 'center', gap: 6, paddingTop: 10, paddingBottom: 8, paddingHorizontal: 4, borderRadius: 20, borderWidth: 2, borderColor: on ? K.blue : 'transparent', backgroundColor: on ? p.tint : 'transparent' }}
              >
                <StudentAvatar id={a.id} size={64} />
                <T k="sm" w="800" numberOfLines={1} color={on ? p.onTint : p.text}>
                  {label}
                </T>
                {on ? (
                  <Pop style={{ position: 'absolute', top: 4, right: 10 }}>
                    <View style={{ borderRadius: 999, backgroundColor: p.card }}>
                      <Ms name="check_circle" fill size={22} color={p.primary} />
                    </View>
                  </Pop>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </Col>
    </OnboardingScreen>
  );
}
