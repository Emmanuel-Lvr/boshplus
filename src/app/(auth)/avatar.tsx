import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { AVATARS, DEFAULT_AVATAR, isAvatarId } from '@/avatars';
import { OnboardingScreen } from '@/components/onboarding/OnboardingScreen';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { Icon } from '@/components/ui/Icon';
import { PopIn } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { ACCOUNT_ROUTE } from '@/data/onboarding';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useOnboardingStore } from '@/store/onboarding';
import { colors } from '@/theme';

/** Between personalisation and account creation: the student picks the picture they will be known by. Professor Ollie until they choose. */
export default function AvatarScreen() {
  const router = useRouter();
  const t = useT();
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
      <View className="mb-space-md items-center gap-1">
        <PopIn>
          <StudentAvatar id={current} size={112} ring />
        </PopIn>
        <Text variant="headline-md" className="mt-space-sm tracking-tight" accessibilityRole="header">
          {t('avatar.title')}
        </Text>
        <Text variant="body-md" className="text-center text-on-surface-variant">
          {t('avatar.subtitle')}
        </Text>
      </View>
      <View className="flex-row flex-wrap">
        {AVATARS.map((a) => {
          const isCurrent = a.id === current;
          const label = t(`avatar.${a.id}`);
          return (
            <View key={a.id} style={{ width: '33.333%' }} className="items-center pb-4">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ selected: isCurrent }}
                onPress={() => {
                  haptic.tap();
                  setAvatar(a.id);
                }}
                className="items-center gap-1.5"
              >
                <View>
                  <StudentAvatar id={a.id} size={92} ring={isCurrent} />
                  {isCurrent ? (
                    <View className="absolute bottom-0 right-0 h-7 w-7 items-center justify-center rounded-full bg-primary" style={{ boxShadow: `0 0 0 3px ${colors.surface}` }}>
                      <Icon name="check" size={18} color={colors['on-primary']} />
                    </View>
                  ) : null}
                </View>
                <Text variant="label-md" weight={isCurrent ? '900' : '700'} numberOfLines={1} className={isCurrent ? 'text-primary' : 'text-on-surface-variant'}>
                  {label}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </OnboardingScreen>
  );
}
