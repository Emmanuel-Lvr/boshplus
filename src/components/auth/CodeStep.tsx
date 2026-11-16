import { useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View, type TextInputInstance } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Icon } from '@/components/ui/Icon';
import { PopIn } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { colors, FONT_SCALE_CAP } from '@/theme';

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
}

/**
 * "Enter the 6-digit code we emailed you": the same step for confirming a new account, a new phone, and a password
 * reset. Six boxes show the digits; one hidden field underneath takes the typing, so paste and the keyboard's
 * "From Messages / Mail" suggestion (one-time-code) still fill all six at once.
 */
export function CodeStep({ email, busy, error, submitLabel, submitIcon, onSubmit, onResend, onBack, hedge, reason }: CodeStepProps) {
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
          {hedge ? 'If there is an account for this address, we sent it a 6-digit code' : 'Enter the 6 digits we sent to'}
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
                <View className="h-[60px] items-center justify-center rounded-2xl bg-primary-container" style={{ boxShadow: '0 4px 0 0 #2741D9' }}>
                  <Text variant="headline-md" weight="900" className="text-on-primary">
                    {digit}
                  </Text>
                </View>
              </PopIn>
            ) : (
              <View
                key={i}
                className={`h-[60px] flex-1 items-center justify-center rounded-2xl ${i === active ? 'bg-surface-container-lowest' : 'bg-surface-container-low'}`}
                style={{
                  borderWidth: 2,
                  borderStyle: i === active ? 'solid' : 'dashed',
                  borderColor: i === active ? colors['primary-container'] : colors['outline-variant'],
                  boxShadow: i === active ? `0 0 0 4px ${colors['primary-fixed']}` : '0 0 0 0 transparent',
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
      <View className="flex-row gap-2" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {digits.map((digit, i) => (
          <View key={i} className="h-1.5 flex-1 rounded-full" style={{ backgroundColor: digit ? '#22C55E' : colors['surface-container-highest'] }} />
        ))}
      </View>
      <Text variant="body-sm" className="text-center text-on-surface-variant">
        {code.length > 0 && code.length < LENGTH ? `${LENGTH - code.length} more digit${LENGTH - code.length === 1 ? '' : 's'}. ` : ''}The code expires in 10 minutes.
      </Text>

      <ErrorBanner message={error} />

      <TactileButton
        label={busy ? 'Checking...' : submitLabel}
        radius={16}
        labelWeight="900"
        leadingIcon={busy ? undefined : submitIcon}
        trailingIcon={busy || submitIcon ? undefined : 'arrow_forward'}
        disabled={!ready || busy}
        onPress={() => onSubmit(code)}
      />

      <View className="flex-row items-center justify-center gap-2">
        {secondsLeft > 0 ? <CountdownRing fraction={secondsLeft / RESEND_AFTER_SECONDS} /> : null}
        <Text variant="body-md" className="text-on-surface-variant">
          Didn&apos;t get it?
        </Text>
        <Pressable accessibilityRole="button" disabled={secondsLeft > 0 || busy} onPress={resend} hitSlop={8}>
          <Text variant="label-lg" className={secondsLeft > 0 || busy ? 'text-on-surface-variant' : 'text-primary'}>
            {secondsLeft > 0 ? `Resend in ${timer}` : 'Resend code'}
          </Text>
        </Pressable>
      </View>

      <View
        className="mt-auto flex-row items-start gap-3 rounded-2xl bg-surface-container-lowest p-3.5"
        style={{ borderWidth: 1.5, borderColor: colors['surface-container-highest'], boxShadow: `0 4px 0 0 ${colors['surface-container-highest']}` }}
      >
        <View className="h-9 w-9 items-center justify-center rounded-xl bg-tertiary-fixed">
          <Icon name="verified_user" size={20} color={colors.tertiary} />
        </View>
        <View className="min-w-0 flex-1 gap-0.5">
          <Text variant="label-sm" className="text-tertiary" style={{ letterSpacing: 0.8 }}>
            WHY A CODE?
          </Text>
          <Text variant="body-sm" className="text-on-surface">
            {reason ?? 'It keeps your account safe.'} Not there? Look in your spam folder.
          </Text>
        </View>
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
        stroke={colors['primary-container']}
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeDasharray={`${length} ${length}`}
        strokeDashoffset={length * (1 - fraction)}
        transform="rotate(-90 14 14)"
      />
    </Svg>
  );
}
