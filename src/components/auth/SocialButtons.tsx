import { ActivityIndicator, Pressable, View } from 'react-native';

import type { SocialProvider, SocialSignIn } from '@/auth/useSocialSignIn';
import { T } from '@/components/kit';

import { OrDivider } from './AuthScreen';
import { ErrorBanner } from './ErrorBanner';
import { AppleMark, GoogleMark } from './SocialMarks';

/**
 * Google and Apple side by side at the top of the form (the quickest way in), then "or with email" (canvas "Log in"): Google on a
 * white card with its coloured mark, Apple on a near-black card with the white mark, each with its name, on the app's tactile
 * lip, sinking when pressed. Screen readers hear "Continue with Google" / "Continue with Apple". While one is opening it shows
 * a spinner and the other waits, greyed. Nothing is drawn when social sign-in is not available (no accounts, or the web).
 */
export function SocialButtons({ social, disabled = false }: { social: SocialSignIn; disabled?: boolean }) {
  if (!social.available) return null;
  const order: SocialProvider[] = ['google', 'apple'];
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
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

/** The two looks from the design: white Google, near-black Apple. Fixed colours, like the brands' own buttons. */
const LOOK = {
  google: { bg: '#ffffff', ink: '#14142b', border: '#e6e8f0', lip: '#e6e8f0' },
  apple: { bg: '#14142b', ink: '#ffffff', border: null, lip: '#000000' },
} as const;

function SocialButton({ provider, busy, disabled, onPress }: { provider: SocialProvider; busy: boolean; disabled: boolean; onPress: () => void }) {
  const look = LOOK[provider];
  return (
    <Pressable style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={`Continue with ${LABEL[provider]}`} accessibilityState={{ disabled, busy }} disabled={disabled} onPress={onPress}>
      {({ pressed }) => (
        <View
          style={{
            height: 52,
            borderRadius: 16,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            backgroundColor: look.bg,
            borderWidth: look.border ? 1.5 : 0,
            borderColor: look.border ?? undefined,
            opacity: disabled && !busy ? 0.6 : 1,
            transform: [{ translateY: pressed ? 4 : 0 }],
            boxShadow: pressed ? 'none' : `0 4px 0 0 ${look.lip}`,
          }}
        >
          {busy ? (
            <ActivityIndicator color={look.ink} />
          ) : (
            <>
              {provider === 'apple' ? <AppleMark size={20} color={look.ink} /> : <GoogleMark size={20} />}
              <T w="900" size={15} lh={20} color={look.ink}>
                {LABEL[provider]}
              </T>
            </>
          )}
        </View>
      )}
    </Pressable>
  );
}
