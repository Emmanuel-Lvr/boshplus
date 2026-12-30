import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { Ms, T } from '@/components/kit';
import { EASE, kf } from '@/components/moments/kit';
import { useT } from '@/i18n';
import { useInvite } from '@/invite/store';
import { haptic } from '@/lib/haptics';

import { Gift } from './GiftArt';
import { useRun } from './run';

const NUDGE_MS = 1100;

/** On Home while there is a gift: tied up until the first lesson, or ready to open. Nothing at all otherwise. */
export function GiftHomeCard() {
  const state = useInvite((s) => s.state);
  const opened = useInvite((s) => s.opened);
  const problem = useInvite((s) => s.problem);
  const gift = state?.gift;
  const t = useT();
  if (problem) return <Card title={t('invite.notNew')} body={t('invite.notNewBody')} href={{ pathname: '/gift-code' }} />;
  if (gift?.status === 'waiting') return <Card title={t('invite.homeWaiting', { name: gift.name ?? t('invite.friendFallback') })} body={t('invite.homeWaitingBody')} href={{ pathname: '/invite-gift', params: { id: gift.id } }} />;
  const ready = [...(gift?.status === 'done' ? [{ id: gift.id, name: gift.name }] : []), ...(state?.friends ?? []).filter((f) => f.status === 'done' && f.paid)].find((g) => !opened.includes(g.id));
  if (!ready) return null;
  return <Card title={t('invite.homeReady')} body={t('invite.homeReadyBody', { name: ready.name ?? t('invite.friendFallback') })} href={{ pathname: '/invite-gift', params: { id: ready.id } }} />;
}

function Card({ title, body, href }: { title: string; body: string; href: { pathname: '/invite-gift' | '/gift-code'; params?: { id: string } } }) {
  const router = useRouter();
  const run = useRun(NUDGE_MS, { auto: true, delay: 900 });
  const box = useAnimatedStyle(() => ({ transform: [{ rotate: `${kf(run.t.value, NUDGE_MS, [[0, 0], [15, -9], [30, 9], [45, -7], [60, 7], [75, -3], [100, 0]], EASE.inOut)}deg` }] }));
  const lid = useAnimatedStyle(() => ({ transform: [{ translateY: kf(run.t.value, NUDGE_MS, [[0, 0], [30, -5], [60, -5], [80, 0]], EASE.inOut) }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${body}`}
      onPress={() => {
        haptic.tap();
        router.push(href);
      }}
      style={{ marginBottom: 5 }}
    >
      {({ pressed }) => (
        <View style={[{ minHeight: 84, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 22, backgroundColor: '#7c4dff', flexDirection: 'row', alignItems: 'center', gap: 12 }, pressed ? { transform: [{ translateY: 4 }] } : { boxShadow: '0 5px 0 0 #5a2fd6' }]}>
          <Animated.View style={[{ transformOrigin: 'bottom' }, box]}>
            <Gift size={60} lid={lid} shadow={false} />
          </Animated.View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={18} lh={23} w="900" color="#ffffff">
              {title}
            </T>
            <T size={14} lh={19} w="700" color="#ffffff">
              {body}
            </T>
          </View>
          <Ms name="chevron_right" size={26} color="#ffffff" />
        </View>
      )}
    </Pressable>
  );
}
