import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { InviteGate } from '@/components/invite/InviteGate';
import { useRun, type Run } from '@/components/invite/run';
import { IconBtn, Ms, T } from '@/components/kit';
import { EASE, kf } from '@/components/moments/kit';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { PopIn } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { inviteLink } from '@/invite/code';
import { qrPath } from '@/invite/qr';
import { useInvites } from '@/invite/useInvites';
import { haptic } from '@/lib/haptics';
import { useUserStore } from '@/store/user';

const BEAM_MS = 2600;
/** A friend who joins shows here within a few seconds. */
const LOOK_EVERY = 6000;

/** "Scan in class": the code on the whole screen for a friend's camera. The picture is made on the phone, so it needs no signal. */
export default function InviteClassScreen() {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { state, outcome, refresh } = useInvites(LOOK_EVERY);
  const name = useUserStore((s) => s.name);
  const avatar = useUserStore((s) => s.avatar);
  const first = name && name !== 'Student' ? name.split(' ')[0] : '';
  const beam = useRun(BEAM_MS, { auto: true, delay: 500 });
  const qr = useMemo(() => (state ? qrPath(inviteLink(state.code)) : null), [state]);

  // Whoever was here before this screen opened is not news.
  const [known, setKnown] = useState<string[] | null>(null);
  if (state && known === null) setKnown(state.friends.map((f) => f.id));
  const joined = known && state ? state.friends.findLast((f) => !known.includes(f.id)) : undefined;
  const joinedId = joined?.id;
  useEffect(() => {
    if (joinedId) haptic.success();
  }, [joinedId]);

  const line = useAnimatedStyle(() => ({ opacity: kf(beam.t.value, BEAM_MS, [[0, 0], [6, 1], [90, 1], [100, 0]]), transform: [{ translateY: kf(beam.t.value, BEAM_MS, [[0, -54], [50, 190], [96, -54]], EASE.inOut) }] }));

  return (
    <View style={{ flex: 1, backgroundColor: '#7c4dff', paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 16) + 8 }}>
      <StatusBar style="light" />
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 }}>
        <IconBtn icon="close" color="#ffffff" label={t('community.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/invite'))} />
        <T k="h3" size={20} lh={26} w="900" center color="#ffffff" accessibilityRole="header" style={{ flex: 1 }}>
          {t('invite.scan')}
        </T>
        <View style={{ width: 44 }} />
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, gap: 18 }}>
        <Ripple run={beam} />
        <InviteGate state={state} outcome={outcome} onRetry={() => void refresh()}>
          {(known2) => (
            <View style={{ width: 300, paddingBottom: 18, borderRadius: 28, backgroundColor: '#ffffff', alignItems: 'center', boxShadow: '0 6px 0 0 #d9ceff' }}>
              <View style={{ marginTop: -36, borderRadius: 41, borderWidth: 5, borderColor: '#ffffff' }}>
                <StudentAvatar id={avatar} size={72} />
              </View>
              <T size={20} lh={26} w="900" center color="#191930">
                {first ? t('invite.codeOf', { name: first }) : t('invite.yourCode')}
              </T>
              {qr ? (
                <View accessible accessibilityRole="image" accessibilityLabel={t('invite.scanA11y', { code: known2.code })} style={{ marginTop: 10, width: 232, height: 232, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
                  <Svg width={220} height={220} viewBox={`0 0 ${qr.size} ${qr.size}`}>
                    <Path d={qr.d} fill="#2f1a99" />
                  </Svg>
                  <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, height: 54, borderBottomWidth: 3, borderBottomColor: '#7c4dff' }, line]}>
                    <LinearGradient colors={['rgba(124,77,255,0)', 'rgba(124,77,255,0.3)']} style={{ flex: 1 }} />
                  </Animated.View>
                </View>
              ) : null}
              <T size={24} lh={32} w="900" center color="#4a2bd1" style={{ letterSpacing: 1 }}>
                {known2.code}
              </T>
            </View>
          )}
        </InviteGate>
        <View style={{ minHeight: 82, alignSelf: 'stretch', justifyContent: 'center' }} accessibilityLiveRegion="polite">
          {joined ? (
            <PopIn>
              <View style={{ borderRadius: 20, backgroundColor: '#ffffff', padding: 10, flexDirection: 'row', alignItems: 'center', gap: 12, boxShadow: '0 5px 0 0 #d9ceff' }}>
                <StudentAvatar id={joined.avatar} size={52} />
                <View style={{ flex: 1 }}>
                  <T size={17} lh={23} w="900" color="#191930">
                    {t('invite.joined', { name: joined.name })}
                  </T>
                  <T size={14} lh={19} w="700" color="#4b4b66">
                    {t('invite.joinedBody')}
                  </T>
                </View>
                <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: '#11803c', alignItems: 'center', justifyContent: 'center' }}>
                  <Ms name="check" size={20} color="#ffffff" />
                </View>
              </View>
            </PopIn>
          ) : (
            <T size={16} lh={23} w="700" center color="#ffffff">
              {t('invite.scanHint')}
            </T>
          )}
        </View>
      </View>
    </View>
  );
}

/** Two rings that open around the card as the beam crosses it. */
function Ripple({ run }: { run: Run }) {
  return (
    <>
      <RippleRing run={run} at={0} />
      <RippleRing run={run} at={45} />
    </>
  );
}

function RippleRing({ run, at }: { run: Run; at: number }) {
  const style = useAnimatedStyle(() => ({ opacity: kf(run.t.value, BEAM_MS, [[at, 0], [at + 4, 0.6], [at + 50, 0]]), transform: [{ scale: kf(run.t.value, BEAM_MS, [[at, 0.75], [at + 50, 1.5]], EASE.out) }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: 320, height: 320, borderRadius: 160, borderWidth: 3, borderColor: '#ffffff' }, style]} />;
}
