import { useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View, type TextInputInstance } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { ICON_ART } from '@/components/ui/ArtIcon';
import { Icon } from '@/components/ui/Icon';
import { PopIn } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { colors, FONT_SCALE_CAP } from '@/theme';

import { InfoCard } from './AuthScreen';
import { ErrorBanner } from './ErrorBanner';

const RESEND_AFTER_SECONDS = 30;
const LENGTH = 6;

interface CodeStepProps {
  /** Where the code was sent. */
  email: string;
  busy: boolean;
  error: string | null;
  submitLabel: string;
  /** Material Symbols name before the button's label (Log In's "Unlock my account" has a lock). */
  submitIcon?: string;
  onSubmit: (code: string) => void;
  /** Asks for a new code. */
  onResend: () => void;
  /** Goes back to fix the email address (or to leave the step): the CHANGE button next to the address. */
  onBack: () => void;
  backLabel?: string;
  /** For a password reset: say "if there is an account" rather than claiming a code was sent, so the screen never confirms who has one. */
  hedge?: boolean;
  /** One line for the "Why a code?" card: why this code is being asked for. */
  reason?: string;
  /** Told how many digits are in, so the picture above can light its slots as they are typed. */
  onProgress?: (digits: number) => void;
}

/**
 * "Enter the 6-digit code we emailed you": the same step for confirming a new account, a new phone, and a password
 * reset. Six boxes show the digits; one hidden field underneath takes the typing, so paste and the keyboard's
 * "From Messages / Mail" suggestion (one-time-code) still fill all six at once.
 */
export function CodeStep({ email, busy, error, submitLabel, submitIcon, onSubmit, onResend, onBack, hedge, reason, onProgress }: CodeStepProps) {
  const [code, setCode] = useState('');
  const [focused, setFocused] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(RESEND_AFTER_SECONDS);
  const input = useRef<TextInputInstance>(null);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const id = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [secondsLeft]);

  const ready = code.trim().length >= LENGTH;
  const resend = () => {
    setCode('');
    onProgress?.(0);
    setSecondsLeft(RESEND_AFTER_SECONDS);
    onResend();
  };
  const digits = Array.from({ length: LENGTH }, (_, i) => code[i] ?? '');
  const active = focused ? Math.min(code.length, LENGTH - 1) : -1;
  const timer = `0:${String(secondsLeft).padStart(2, '0')}`;

  return (
    <View className="flex-1 gap-4">
      <View className="items-center gap-1.5">
        <Text variant="body-md" className="text-center text-on-surface-variant">
          {hedge ? 'If this email has an account, 6 secret digits are on their way to' : 'I sent 6 secret digits to'}
        </Text>
        <View className="flex-row items-center gap-1.5 rounded-full bg-surface-container-lowest py-1 pl-3 pr-1.5" style={{ borderWidth: 1.5, borderColor: colors['surface-container-highest'] }}>
          <Text variant="label-md" weight="800" numberOfLines={1} className="shrink">
            {email}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Change email address" onPress={onBack} hitSlop={8} className="rounded-full bg-primary-fixed px-2 py-0.5">
            <Text variant="label-sm" className="text-on-primary-fixed-variant" style={{ letterSpacing: 0.6 }}>
              CHANGE
            </Text>
          </Pressable>
        </View>
      </View>

      <Pressable accessibilityRole="none" onPress={() => input.current?.focus()} className="mt-2">
        <View className="flex-row gap-2" pointerEvents="none">
          {digits.map((digit, i) =>
            digit ? (
              // A typed digit becomes a solid blue game tile that pops in.
              <PopIn key={`${i}-${digit}`} style={{ flex: 1 }}>
                <View className="h-[60px] items-center justify-center rounded-2xl" style={{ backgroundColor: colors['tertiary-fixed'], borderWidth: 2, borderColor: '#7C4DFF', boxShadow: `0 4px 0 0 ${colors['tertiary-fixed-dim']}` }}>
                  <Text variant="headline-md" weight="900" style={{ fontSize: 26 }}>
                    {digit}
                  </Text>
                </View>
              </PopIn>
            ) : (
              <View
                key={i}
                className="h-[60px] flex-1 items-center justify-center rounded-2xl bg-surface-container-lowest"
                style={{
                  borderWidth: i === active ? 3 : 2,
                  borderColor: i === active ? colors['primary-container'] : colors['surface-container-highest'],
                  boxShadow: `0 4px 0 0 ${i === active ? colors['primary-fixed-dim'] : colors['surface-container-highest']}`,
                }}
              >
                {i === active ? <View className="h-6 w-0.5 rounded-full bg-primary-container" /> : null}
              </View>
            ),
          )}
        </View>
        <TextInput
          ref={input}
          accessibilityLabel="6-digit code"
          maxFontSizeMultiplier={FONT_SCALE_CAP.input}
          value={code}
          onChangeText={(t) => {
            const next = t.replace(/\D/g, '').slice(0, LENGTH);
            setCode(next);
            onProgress?.(next.length);
            // The sixth digit sends it: no extra tap after typing or pasting the code.
            if (next.length === LENGTH && code.length < LENGTH && !busy) onSubmit(next);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          autoCorrect={false}
          autoFocus
          maxLength={LENGTH}
          caretHidden
          onSubmitEditing={() => ready && !busy && onSubmit(code)}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.02, color: 'transparent' }}
        />
      </Pressable>
      <Text variant="body-sm" className="text-center text-on-surface-variant">
        {code.length > 0 && code.length < LENGTH ? `${LENGTH - code.length} more digit${LENGTH - code.length === 1 ? '' : 's'}. ` : 'Your keyboard can fill it straight from your email. '}It works for 10 minutes.
      </Text>

      <ErrorBanner message={error} />

      <TactileButton
        label={busy ? 'Checking…' : submitLabel}
       
        labelWeight="900"
        leadingIcon={busy ? undefined : submitIcon}
        trailingIcon={busy || submitIcon ? undefined : 'arrow_forward'}
        disabled={!ready || busy}
        onPress={() => onSubmit(code)}
      />

      <Pressable accessibilityRole="button" accessibilityLabel={secondsLeft > 0 ? `Resend in ${timer}` : 'Send a new code'} accessibilityState={{ disabled: secondsLeft > 0 || busy }} disabled={secondsLeft > 0 || busy} onPress={resend}>
        {({ pressed }) => (
          <View
            className="h-12 flex-row items-center justify-center gap-2 rounded-xl bg-surface-container-lowest"
            style={{ borderWidth: 1.5, borderColor: colors['surface-container-highest'], transform: [{ translateY: pressed ? 3 : 0 }], boxShadow: pressed || secondsLeft > 0 ? '0 0 0 0 transparent' : `0 4px 0 0 ${colors['surface-container-highest']}` }}
          >
            {secondsLeft > 0 ? <CountdownRing fraction={secondsLeft / RESEND_AFTER_SECONDS} /> : <Icon name="refresh" size={20} color={colors.primary} />}
            <Text variant="label-md" weight="900" style={{ color: secondsLeft > 0 || busy ? colors['on-surface-variant'] : colors.primary }}>
              {secondsLeft > 0 ? `Resend in ${timer}` : 'Send a new code'}
            </Text>
          </View>
        )}
      </Pressable>

      <View className="mt-auto pt-2">
        <InfoCard picture={ICON_ART['icon-safe']} title="Why a code?" body={`${reason ?? 'It keeps your account safe.'} Not there? Look in your spam folder.`} />
      </View>
    </View>
  );
}

/** A small ring that drains as the wait before "Resend code" runs out. */
function CountdownRing({ fraction }: { fraction: number }) {
  const r = 11;
  const length = 2 * Math.PI * r;
  return (
    <Svg width={28} height={28} viewBox="0 0 28 28" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Circle cx={14} cy={14} r={r} fill="none" stroke={colors['surface-container-highest']} strokeWidth={3.5} />
      <Circle
        cx={14}
        cy={14}
        r={r}
        fill="none"
        stroke="#7C4DFF"
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeDasharray={`${length} ${length}`}
        strokeDashoffset={length * (1 - fraction)}
        transform="rotate(-90 14 14)"
      />
    </Svg>
  );
}
