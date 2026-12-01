import { ActivityIndicator, Platform, Pressable, View } from 'react-native';

import type { SocialProvider, SocialSignIn } from '@/auth/useSocialSignIn';
import { colors } from '@/theme';

import { OrDivider } from './AuthScreen';
import { ErrorBanner } from './ErrorBanner';
import { AppleMark, GoogleMark } from './SocialMarks';

/**
 * Apple and Google side by side at the top of the form (the quickest way in), then "or with email": logo-only white cards on the app's
 * tactile lip that sink when pressed (a logo-only button is one of the styles Apple's rules allow; screen readers still
 * hear "Continue with Apple"). While one is opening it shows a spinner in a blue ring and the other waits, greyed.
 * Nothing is drawn when social sign-in is not available (no accounts, or the web).
 */
export function SocialButtons({ social, disabled = false }: { social: SocialSignIn; disabled?: boolean }) {
  if (!social.available) return null;
  // Apple first on iPhones, Google first on Android: each phone's own account is the quickest.
  const order: SocialProvider[] = Platform.OS === 'ios' ? ['apple', 'google'] : ['google', 'apple'];
  return (
    <View>
      <View className="flex-row gap-3">
        {order.map((provider) => (
          <SocialButton key={provider} provider={provider} busy={social.busy === provider} disabled={disabled || social.busy !== null} onPress={() => social.start(provider)} />
        ))}
      </View>
      {social.error ? (
        <View className="pt-3">
          <ErrorBanner message={social.error} />
        </View>
      ) : null}
      <OrDivider label="or with email" />
    </View>
  );
}

const LABEL = { apple: 'Apple', google: 'Google' } as const;

function SocialButton({ provider, busy, disabled, onPress }: { provider: SocialProvider; busy: boolean; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable className="flex-1" accessibilityRole="button" accessibilityLabel={`Continue with ${LABEL[provider]}`} accessibilityState={{ disabled, busy }} disabled={disabled} onPress={onPress}>
      {({ pressed }) => (
        <View
          className="h-[52px] flex-row items-center justify-center rounded-2xl bg-surface-container-lowest"
          style={{
            borderWidth: busy ? 2 : 1.5,
            borderColor: busy ? colors['primary-container'] : colors['outline-variant'],
            opacity: disabled && !busy ? 0.6 : 1,
            transform: [{ translateY: pressed ? 4 : 0 }],
            boxShadow: busy ? `0 0 0 4px ${colors['primary-fixed']}` : pressed ? '0 0 0 0 transparent' : `0 4px 0 0 ${colors['surface-container-highest']}`,
          }}
        >
          {busy ? <ActivityIndicator color={colors['primary-container']} /> : provider === 'apple' ? <AppleMark size={24} color={colors['on-surface']} /> : <GoogleMark size={24} />}
        </View>
      )}
    </Pressable>
  );
}
