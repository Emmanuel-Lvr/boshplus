import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Ms, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { PopIn } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { useInvite } from '@/invite/store';
import { haptic } from '@/lib/haptics';

import { Gift } from './GiftArt';

/** On sign-up: "A friend invited me", or whose gift is waiting once a code has been typed. */
export function FriendInviteLink() {
  const t = useT();
  const router = useRouter();
  const pending = useInvite((s) => s.pending);
  const label = pending ? t('invite.signUpGift', { name: pending.name }) : t('invite.signUpLink');
  const row = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptic.tap();
        router.push('/(auth)/friend-code');
      }}
    >
      {({ pressed }) => (
        <View style={{ minHeight: 52, paddingHorizontal: 12, borderRadius: 16, backgroundColor: soft().wash, flexDirection: 'row', alignItems: 'center', gap: 10, opacity: pressed ? 0.7 : 1 }}>
          <Gift size={32} shadow={false} />
          <T w="900" size={15} lh={20} color={soft().ink} style={{ flex: 1 }}>
            {label}
          </T>
          <Ms name={pending ? 'check' : 'chevron_right'} size={22} color={pending ? soft().doneInk : kp().mute} />
        </View>
      )}
    </Pressable>
  );
  return pending ? <PopIn key={pending.code}>{row}</PopIn> : row;
}
