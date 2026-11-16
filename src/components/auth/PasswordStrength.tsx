import { View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { colors } from '@/theme';

/**
 * How strong a new password is, 0 to 4: one point for 8+ characters, one for 12+, one for a digit or symbol, one for
 * both upper and lower case. Under 8 characters it is never more than 1, since 8 is the rule the account enforces.
 */
export function passwordScore(password: string): number {
  if (!password) return 0;
  if (password.length < 8) return 1;
  let score = 1;
  if (password.length >= 12) score += 1;
  if (/[\d\W_]/.test(password)) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  return score;
}

const LABELS = ['', 'USE 8+ CHARACTERS', 'OK', 'GOOD', 'STRONG'] as const;
/** The bar warms up as it fills: orange, gold, blue, then green for a strong password (the app's game colours). */
const SEGMENT = ['#FF8F1F', '#FFC93C', '#3D5AFE', '#22C55E'] as const;

/** Four segments under the password field, filling in blue as it gets stronger, with a short word on the right. */
export function PasswordStrength({ password }: { password: string }) {
  const score = passwordScore(password);
  const short = password.length > 0 && password.length < 8;
  const label = short ? LABELS[1] : LABELS[score];
  return (
    <View className="flex-row items-center gap-2.5 px-1" accessible accessibilityLabel={password ? `Password strength: ${label.toLowerCase()}` : 'Use at least 8 characters'}>
      <View className="flex-1 flex-row gap-1.5">
        {[1, 2, 3, 4].map((n) => (
          <View key={n} className="h-2 flex-1 rounded-full" style={{ backgroundColor: n <= score && !short ? SEGMENT[n - 1] : n === 1 && short ? colors.error : colors['surface-container-highest'] }} />
        ))}
      </View>
      <Text variant="label-sm" className={short ? 'text-error' : score === 4 ? '' : 'text-primary'} style={score === 4 && !short ? { letterSpacing: 0.6, color: '#16A34A' } : { letterSpacing: 0.6 }}>
        {password ? label : 'USE 8+ CHARACTERS'}
      </Text>
    </View>
  );
}
