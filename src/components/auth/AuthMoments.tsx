import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { images } from '@/assets';
import { EMAIL_TAKEN_ERROR, NETWORK_ERROR, TOO_MANY_ERROR } from '@/auth/errors';
import { ICON_ART } from '@/components/ui/ArtIcon';
import { gamePicture } from '@/components/ui/GameIcon';
import { Icon } from '@/components/ui/Icon';
import { PopIn, Reveal } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useSheetSound } from '@/hooks/use-sound';
import { colors } from '@/theme';

import { ErrorBanner } from './ErrorBanner';

/* When something goes wrong on the sign-in screens (canvas row "Google, Apple and when things go wrong"), Ollie says so
   kindly and offers the next step, instead of a red error: no connection, too many tries, an email that has an account. */

/**
 * The right card for the error a sign-in step returned: no connection, a short break after too many tries, or the plain
 * error banner (with an optional action, such as "Forgot password?"). An email that already has an account is not shown
 * here: sign-up opens EmailTakenSheet for it.
 */
export function AuthProblem({ error, onRetry, action }: { error: string | null; onRetry?: () => void; action?: { label: string; onPress: () => void } }) {
  if (!error || error === EMAIL_TAKEN_ERROR) return null;
  if (error === NETWORK_ERROR) return <OfflineCard onRetry={onRetry} />;
  if (error === TOO_MANY_ERROR) return <BreakCard action={action} />;
  return <ErrorBanner message={error} action={action} />;
}

/** "No connection right now": Ollie with no signal, what is kept, and Try again. Nothing went wrong but the connection. */
export function OfflineCard({ onRetry }: { onRetry?: () => void }) {
  return (
    <Reveal>
      <View accessibilityRole="alert" accessibilityLiveRegion="polite" className="flex-row items-center gap-3 rounded-2xl bg-surface-container-lowest p-3.5" style={{ boxShadow: `0 4px 0 0 ${colors['surface-container-highest']}` }}>
        <Image source={images.offline} contentFit="contain" style={{ width: 72, height: 72 }} accessibilityLabel="Professor Ollie with no signal" />
        <View className="min-w-0 flex-1 gap-1">
          <Text variant="label-lg">No connection right now</Text>
          <Text variant="body-sm" className="text-on-surface-variant">
            Turn on Wi-Fi or mobile data. Everything you typed is still here.
          </Text>
          {onRetry ? (
            <Pressable accessibilityRole="button" onPress={onRetry} hitSlop={6} className="mt-1 flex-row items-center gap-1 self-start rounded-full bg-primary-fixed px-3.5 py-1.5">
              <Icon name="refresh" size={16} color={colors.primary} />
              <Text variant="label-md" weight="900" className="text-primary">
                Try again
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Reveal>
  );
}

const BREAK_SECONDS = 60;

/**
 * "Time for a quick break": too many tries in a row. The service asks for about a minute, so a ring counts one down (a
 * guide, not a lock: trying again is never blocked here), with the way out when the password may be wrong.
 */
export function BreakCard({ action }: { action?: { label: string; onPress: () => void } }) {
  const [left, setLeft] = useState(BREAK_SECONDS);
  useEffect(() => {
    if (left <= 0) return;
    const id = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);
  const r = 26;
  const length = 2 * Math.PI * r;
  return (
    <Reveal>
      <View accessibilityRole="alert" accessibilityLiveRegion="polite" className="gap-3 rounded-2xl bg-surface-container-lowest p-3.5" style={{ boxShadow: `0 4px 0 0 ${colors['surface-container-highest']}` }}>
        <View className="flex-row items-center gap-3">
          <View accessible accessibilityRole="timer" accessibilityLabel={left > 0 ? `About ${left} seconds before you try again` : 'You can try again now'} style={{ width: 64, height: 64, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={64} height={64} viewBox="0 0 64 64" style={{ position: 'absolute' }}>
              <Circle cx={32} cy={32} r={r} fill="none" stroke={colors['surface-container-highest']} strokeWidth={6} />
              <Circle cx={32} cy={32} r={r} fill="none" stroke="#7C4DFF" strokeWidth={6} strokeLinecap="round" strokeDasharray={`${length} ${length}`} strokeDashoffset={length * (1 - left / BREAK_SECONDS)} transform="rotate(-90 32 32)" />
            </Svg>
            <Image source={gamePicture('timer')} contentFit="contain" style={{ width: 30, height: 30 }} accessible={false} />
          </View>
          <View className="min-w-0 flex-1 gap-0.5">
            <Text variant="label-lg">Time for a quick break</Text>
            <Text variant="body-sm" className="text-on-surface-variant">
              {left > 0 ? `That was a few tries in a row. Try again in about ${left} s. It keeps your account safe from guessers.` : 'You can try again now.'}
            </Text>
          </View>
        </View>
        {action ? (
          <Pressable accessibilityRole="button" onPress={action.onPress} className="flex-row items-center gap-3 rounded-xl px-3 py-2.5" style={{ backgroundColor: colors['surface-container'] }}>
            <Image source={gamePicture('lock')} contentFit="contain" style={{ width: 28, height: 28 }} accessible={false} />
            <Text variant="label-md" weight="900" className="flex-1 text-primary">
              {action.label}
            </Text>
            <Icon name="chevron_right" size={20} color={colors.primary} />
          </Pressable>
        ) : null}
      </View>
    </Reveal>
  );
}

/**
 * "We’ve met before!": signing up with an email that already has an account. A sheet with Ollie thinking, Log in instead
 * (the saved progress comes back), or another email.
 */
export function EmailTakenSheet({ email, visible, onLogIn, onOther }: { email: string; visible: boolean; onLogIn: () => void; onOther: () => void }) {
  const insets = useSafeAreaInsets();
  useSheetSound(visible);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onOther} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20,20,43,0.45)' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Use a different email" onPress={onOther} style={{ flex: 1 }} />
        <View className="items-center gap-3 rounded-t-[28px] bg-surface px-5 pt-2.5" style={{ paddingBottom: Math.max(insets.bottom, 16) + 12 }}>
          <View className="h-[5px] w-11 rounded-full bg-outline-variant" />
          <PopIn>
            <Image source={images.thinking} contentFit="contain" style={{ width: 124, height: 124 }} accessibilityLabel="Professor Ollie thinking" />
          </PopIn>
          <Text variant="headline-md" weight="900" className="text-center" accessibilityRole="header">
            We’ve Met Before!
          </Text>
          <Text variant="body-md" className="text-center text-on-surface-variant">
            <Text variant="body-md" weight="900">
              {email || 'This email'}
            </Text>
            {' already has a BoshPlus account. Log in and your saved progress comes back.'}
          </Text>
          <View className="w-full gap-3 pt-1.5">
            <TactileButton label="Log in instead" trailingIcon="arrow_forward" labelWeight="900" onPress={onLogIn} />
            <TactileButton label="Use a different email" tone="outline" labelWeight="900" onPress={onOther} />
          </View>
          <View className="w-full flex-row items-center gap-3 rounded-2xl px-3.5 py-3" style={{ backgroundColor: colors['surface-container'] }}>
            <Image source={ICON_ART['icon-safe']} contentFit="contain" style={{ width: 32, height: 32 }} accessible={false} />
            <Text variant="body-sm" className="min-w-0 flex-1 text-on-surface-variant">
              Logging in brings back that account’s XP, streak and lessons, just as you left them.
            </Text>
          </View>
        </View>
      </View>
    </Modal>
  );
}
