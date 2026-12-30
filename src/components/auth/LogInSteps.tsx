import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';

import { images } from '@/assets';
import { ICON_ART } from '@/components/ui/ArtIcon';
import { gamePicture } from '@/components/ui/GameIcon';
import { Icon } from '@/components/ui/Icon';
import { kp, T } from '@/components/kit';
import { Moves, RISE } from '@/components/onboarding/introMotion';
import { useT } from '@/i18n';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { colors } from '@/theme';

import { AuthField } from './AuthField';
import { AuthProblem } from './AuthMoments';
import { InfoCard } from './AuthScreen';
import { PasswordField } from './PasswordField';
import { lockLevel, PasswordStrength } from './PasswordStrength';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
export function NewPasswordStep({ busy, error, onSubmit, onLevel }: { busy: boolean; error: string | null; onSubmit: (password: string) => void; /** Told the lock level (0 to 3) as the password changes, for the ring in the picture above. */ onLevel?: (level: number) => void }) {
  const [password, setPassword] = useState('');
  const type = (next: string) => {
    setPassword(next);
    onLevel?.(lockLevel(next));
  };
  const ready = password.length >= 8;
  const strong = lockLevel(password) === 3;
  return (
    <View className="flex-1 gap-3">
      <PasswordField label="New password" hideLabel placeholder="New password (8+ characters)" value={password} onChangeText={type} textContentType="newPassword" autoComplete="new-password" onSubmitEditing={() => ready && !busy && onSubmit(password)} />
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
  { picture: ICON_ART['ui-xp'], key: 'auth.restore.xp' },
  { picture: ICON_ART['ui-streak'], key: 'auth.restore.streak' },
  { picture: ICON_ART['quest-lesson'], key: 'auth.restore.lessons' },
  { picture: ICON_ART['review-cards'], key: 'auth.restore.cards' },
] as const;

/** Three dots running left to right: "on its way", without claiming it has arrived. */
function OnTheWay({ delay }: { delay: number }) {
  const p = kp();
  return (
    <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
      {[0, 1, 2].map((i) => (
        <Moves key={i} frames={{ y: [0, -5, 0, 0], opacity: [0.35, 1, 0.35, 0.35] }} at={[0, 0.2, 0.4, 1]} duration={1200} delay={delay + i * 140} loop>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: p.violetInk }} />
        </Moves>
      ))}
    </View>
  );
}

/**
 * Under the restoring picture: the four kinds of progress coming back, each sliding in with its picture, with a little
 * "on its way" run of dots (the app moves on by itself as soon as everything has arrived), and the note to keep it open.
 */
export function RestoreRows() {
  const t = useT();
  const p = kp();
  return (
    <View style={{ gap: 10 }} accessibilityRole="progressbar" accessibilityLabel={t('auth.restore.t1') + ' ' + t('auth.restore.t2')}>
      {COMING_BACK.map((item, i) => (
        <Moves key={item.key} frames={{ x: [40, -4, 0], opacity: [0, 1, 1] }} at={[0, 0.7, 1]} duration={520} delay={650 + i * 110}>
          <View style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, boxShadow: `0 3px 0 0 ${p.line}` }}>
            <Moves frames={{ rotate: [0, -10, 8, 0], scale: [1, 1.12, 1, 1] }} duration={700} delay={1500 + i * 700} ease="inOut">
              <Image source={item.picture} contentFit="contain" style={{ width: 34, height: 34 }} accessible={false} />
            </Moves>
            <T k="b" size={15} lh={20} w="800" style={{ flex: 1, minWidth: 0 }}>
              {t(item.key)}
            </T>
            <View accessible accessibilityLabel={t('auth.restore.onWay')}>
              <OnTheWay delay={900 + i * 200} />
            </View>
          </View>
        </Moves>
      ))}
      <Moves frames={RISE} duration={500} delay={1200}>
        <T k="sm" center color={p.sub} style={{ paddingTop: 6 }}>
          {t('auth.restore.note')}
        </T>
      </Moves>
    </View>
  );
}
