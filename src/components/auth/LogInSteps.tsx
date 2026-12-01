import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';

import { images } from '@/assets';
import { ICON_ART } from '@/components/ui/ArtIcon';
import { gamePicture } from '@/components/ui/GameIcon';
import { Icon } from '@/components/ui/Icon';
import { PopIn, Pulse } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { colors } from '@/theme';

import { AuthField } from './AuthField';
import { AuthProblem } from './AuthMoments';
import { InfoCard } from './AuthScreen';
import { PasswordField } from './PasswordField';
import { lockLevel, PasswordStrength } from './PasswordStrength';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const STOPS = [
  { icon: 'mail', label: 'YOUR EMAIL', fill: colors['primary-container'], edge: '#2741D9', ring: 'rgba(61,90,254,0.14)', fg: '#ffffff', ink: colors.primary },
  { icon: 'key', label: 'THE CODE', fill: '#7C4DFF', edge: '#5A2EE6', ring: 'rgba(124,77,255,0.14)', fg: '#ffffff', ink: colors.tertiary },
  { icon: 'lock', label: 'NEW PASSWORD', fill: '#FFC93C', edge: '#DDA312', ring: 'rgba(255,201,60,0.24)', fg: '#14142b', ink: colors['on-secondary-container'] },
] as const;

/**
 * The password reset as three stops on a little path, like Learn (canvas row "Forgot password: three stops"): the
 * stops before `at` are green ticks, `at` glows in its own colour, the ones after wait in grey.
 */
export function ResetStops({ at }: { at: 1 | 2 | 3 }) {
  return (
    <View accessible accessibilityLabel={`Three stops: your email, the code, a new password. You are on stop ${at}.`} className="mb-4 flex-row rounded-[22px] bg-surface-container-lowest px-2.5 py-3.5" style={{ boxShadow: `0 4px 0 0 ${colors['surface-container-highest']}` }}>
      {STOPS.map((stop, i) => {
        const n = i + 1;
        const done = n < at;
        const now = n === at;
        return (
          <View key={stop.label} className="flex-1 items-center gap-1.5">
            {done ? (
              <PopIn delay={i * 80}>
                <View className="h-[52px] w-[52px] items-center justify-center rounded-full" style={{ backgroundColor: '#22C55E', boxShadow: '0 5px 0 0 #16A34A' }}>
                  <Icon name="check" size={28} color="#052e16" />
                </View>
              </PopIn>
            ) : (
              <View
                className="h-[52px] w-[52px] items-center justify-center rounded-full"
                style={now ? { backgroundColor: stop.fill, boxShadow: `0 5px 0 0 ${stop.edge}, 0 0 0 8px ${stop.ring}` } : { backgroundColor: colors['surface-container-highest'], boxShadow: `0 5px 0 0 ${colors['outline-variant']}` }}
              >
                <Icon name={stop.icon} size={26} color={now ? stop.fg : colors.outline} />
              </View>
            )}
            <Text variant="label-sm" weight={done || now ? '900' : '800'} style={{ letterSpacing: 0.4, color: done ? '#16803C' : now ? stop.ink : colors['on-surface-variant'] }}>
              {stop.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** Forgotten password, stop 1: where to send the code. */
export function ResetEmailStep({ initialEmail, busy, error, onSubmit }: { initialEmail: string; busy: boolean; error: string | null; onSubmit: (email: string) => void }) {
  const [email, setEmail] = useState(initialEmail);
  const ready = EMAIL.test(email.trim());
  return (
    <View className="flex-1 gap-4">
      <AuthField
        label="Email address"
        hideLabel
        icon="mail"
        placeholder="Email address"
        value={email}
        valid={ready}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        onSubmitEditing={() => ready && !busy && onSubmit(email)}
      />
      <AuthProblem error={error} onRetry={() => ready && onSubmit(email)} />
      <TactileButton label={busy ? 'Sending…' : 'Send my code'} trailingIcon={busy ? undefined : 'arrow_forward'} labelWeight="900" disabled={!ready || busy} onPress={() => onSubmit(email)} />
      <View className="mt-auto pt-4">
        <InfoCard picture={gamePicture('bolt') ?? ICON_ART['icon-safe']} tone="soft" body="A new password changes nothing else. Your XP, streak and lessons stay exactly as they are." />
      </View>
    </View>
  );
}

/**
 * Forgotten password, stop 3: the new password, once. The eye shows what was typed, so (as on sign-up) there is no
 * second box to type it into again. The lock meter and Ollie's tip help choose a strong one. Signs the student in.
 */
export function NewPasswordStep({ busy, error, onSubmit }: { busy: boolean; error: string | null; onSubmit: (password: string) => void }) {
  const [password, setPassword] = useState('');
  const ready = password.length >= 8;
  const strong = lockLevel(password) === 3;
  return (
    <View className="flex-1 gap-3">
      <PasswordField label="New password" hideLabel placeholder="New password (8+ characters)" value={password} onChangeText={setPassword} textContentType="newPassword" autoComplete="new-password" onSubmitEditing={() => ready && !busy && onSubmit(password)} />
      <PasswordStrength password={password} />
      <View className="gap-1.5 px-1">
        <Rule met={ready} text="At least 8 characters" />
        <Rule met={strong} text="For a strong lock, add a number or a third word" />
      </View>
      <InfoCard picture={images.thinking} tone="gold" title="Ollie’s tip:" body="three random words with a number, like a fruit, a river and your lucky number, are easy to remember and hard to guess." />
      <AuthProblem error={error} onRetry={() => ready && onSubmit(password)} />
      <View className="mt-auto pt-3">
        <TactileButton label={busy ? 'Saving…' : 'Save and log in'} leadingIcon={busy ? undefined : 'lock'} labelWeight="900" disabled={!ready || busy} onPress={() => onSubmit(password)} />
      </View>
    </View>
  );
}

function Rule({ met, text }: { met: boolean; text: string }) {
  return (
    <View className="flex-row items-center gap-2" accessible accessibilityLabel={`${text}${met ? ', done' : ''}`}>
      <Icon name={met ? 'check_circle' : 'radio_button_unchecked'} size={20} color={met ? '#16803C' : colors.outline} />
      <Text variant="body-sm" weight={met ? '800' : '500'} style={{ color: met ? '#16803C' : colors['on-surface-variant'] }}>
        {text}
      </Text>
    </View>
  );
}

const COMING_BACK = [
  { picture: gamePicture('bolt'), title: 'Your XP and level' },
  { picture: gamePicture('local_fire_department'), title: 'Your streak' },
  { picture: ICON_ART['quest-lesson'], title: 'Finished lessons and scores' },
  { picture: ICON_ART['review-cards'], title: 'Flashcards and mistakes' },
] as const;

/**
 * Shown right after logging in, while the student's saved progress arrives from their account: Ollie at his treasure
 * chest and what is coming back. After a password reset it says the new password is saved.
 */
export function RestoringStep({ failed, onRetry, name, newPassword = false }: { failed: boolean; onRetry: () => void; name?: string; newPassword?: boolean }) {
  if (failed) {
    return (
      <View className="flex-1 items-center gap-3 pt-4">
        <Image source={images.offline} contentFit="contain" style={{ width: 160, height: 160 }} accessibilityLabel="Professor Ollie with no signal" />
        <Text variant="headline-lg-mobile" weight="900" className="text-center" accessibilityRole="header">
          You’re Logged In
        </Text>
        <Text variant="body-md" className="text-center text-on-surface-variant">
          But your saved progress didn’t arrive. Check your internet connection and try again.
        </Text>
        <View className="w-full pt-2">
          <TactileButton label="Try again" leadingIcon="refresh" labelWeight="900" onPress={onRetry} />
        </View>
      </View>
    );
  }
  return (
    <View className="flex-1 gap-4" accessibilityRole="progressbar" accessibilityLabel="Bringing your progress back">
      <View className="items-center gap-1">
        <Image source={images.chest} contentFit="contain" style={{ width: 170, height: 170 }} accessibilityLabel="Professor Ollie opening a treasure chest" />
        {newPassword ? (
          <View className="flex-row items-center gap-1 rounded-full py-1 pl-1.5 pr-3" style={{ backgroundColor: '#d7f5e6' }}>
            <Image source={gamePicture('check_circle')} contentFit="contain" style={{ width: 18, height: 18 }} accessible={false} />
            <Text variant="label-sm" weight="900" style={{ color: '#04694b' }}>
              NEW PASSWORD SAVED
            </Text>
          </View>
        ) : (
          <Text variant="label-sm" className="text-primary" style={{ letterSpacing: 0.8 }}>
            {name ? `WELCOME BACK, ${name.toUpperCase()}` : 'WELCOME BACK'}
          </Text>
        )}
        <Text variant="headline-lg-mobile" weight="900" className="text-center" accessibilityRole="header">
          {newPassword ? 'You’re Back In!' : 'Bringing Your Progress Back'}
        </Text>
        <Text variant="body-md" className="text-center text-on-surface-variant">
          Everything you earned is coming home to this phone.
        </Text>
      </View>
      <View className="gap-2.5">
        {COMING_BACK.map((item, i) => (
          <PopIn key={item.title} delay={150 + i * 90}>
            <View className="flex-row items-center gap-3 rounded-2xl bg-surface-container-lowest px-3.5 py-3" style={{ boxShadow: `0 3px 0 0 ${colors['surface-container-highest']}` }}>
              {item.picture ? <Image source={item.picture} contentFit="contain" style={{ width: 34, height: 34 }} accessible={false} /> : null}
              <Text variant="label-lg" className="min-w-0 flex-1">
                {item.title}
              </Text>
              <Pulse>
                <View className="h-3 w-3 rounded-full bg-primary-container" />
              </Pulse>
            </View>
          </PopIn>
        ))}
      </View>
      <Text variant="body-sm" className="mt-auto text-center text-on-surface-variant">
        This takes a few seconds. Keep the app open.
      </Text>
    </View>
  );
}
