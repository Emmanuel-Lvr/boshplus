import { ActivityIndicator, Platform, Pressable, View } from 'react-native';

import type { SocialProvider, SocialSignIn } from '@/auth/useSocialSignIn';
import { Text } from '@/components/ui/Text';
import { colors } from '@/theme';

import { OrDivider } from './AuthScreen';
import { ErrorBanner } from './ErrorBanner';
import { AppleMark, GoogleMark } from './SocialMarks';

/**
 * "Continue with Apple" and "Continue with Google" above the email form, then "or". Apple's button is black with the
 * white Apple mark (Apple's own style rules), Google's is white with Google's coloured mark. Both sit on the app's
 * tactile lip and sink when pressed. Nothing is drawn when social sign-in is not available (no accounts, or the web).
 */
export function SocialButtons({ social, disabled = false }: { social: SocialSignIn; disabled?: boolean }) {
  if (!social.available) return null;
  // Apple first on iPhones, Google first on Android: each phone's own account is the quickest.
  const order: SocialProvider[] = Platform.OS === 'ios' ? ['apple', 'google'] : ['google', 'apple'];
  return (
    <View>
      <View className="gap-3">
        {order.map((provider) => (
          <SocialButton key={provider} provider={provider} busy={social.busy === provider} disabled={disabled || social.busy !== null} onPress={() => social.start(provider)} />
        ))}
      </View>
      {social.error ? (
        <View className="pt-3">
          <ErrorBanner message={social.error} />
        </View>
      ) : null}
      <OrDivider />
    </View>
  );
}

const LOOK = {
  apple: { label: 'Continue with Apple', fill: '#000000', lip: '#3a3a3c', text: '#ffffff', border: '#000000' },
  google: { label: 'Continue with Google', fill: '#ffffff', lip: colors['surface-container-highest'], text: colors['on-surface'], border: colors['outline-variant'] },
} as const;

function SocialButton({ provider, busy, disabled, onPress }: { provider: SocialProvider; busy: boolean; disabled: boolean; onPress: () => void }) {
  const look = LOOK[provider];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={look.label} accessibilityState={{ disabled, busy }} disabled={disabled} onPress={onPress}>
      {({ pressed }) => (
        <View
          className="h-[54px] flex-row items-center justify-center gap-2.5 rounded-2xl"
          style={{
            backgroundColor: look.fill,
            borderWidth: 1.5,
            borderColor: look.border,
            opacity: disabled && !busy ? 0.6 : 1,
            transform: [{ translateY: pressed ? 4 : 0 }],
            boxShadow: pressed ? '0 0 0 0 transparent' : `0 4px 0 0 ${look.lip}`,
          }}
        >
          {busy ? <ActivityIndicator color={look.text} /> : provider === 'apple' ? <AppleMark size={20} color="#ffffff" /> : <GoogleMark size={20} />}
          <Text variant="label-lg" style={{ color: look.text }}>
            {look.label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}
