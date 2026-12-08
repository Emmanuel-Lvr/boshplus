import { Image } from 'expo-image';
import { View } from 'react-native';

import { gamePicture } from '@/components/ui/GameIcon';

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

/** The lock the meter shows, 0 to 3: under 8 characters none; then okay, good, strong (a score of 3 or 4 is strong). */
export function lockLevel(password: string): 0 | 1 | 2 | 3 {
  if (password.length < 8) return 0;
  const score = passwordScore(password);
  return score >= 3 ? 3 : score === 2 ? 2 : 1;
}

const LOCK = [
  { word: 'Use 8+ characters', fill: colors.error, ink: colors.error },
  { word: 'Okay lock', fill: '#FF8F1F', ink: '#B85A00' },
  { word: 'Good lock', fill: '#FFC93C', ink: colors['on-secondary-container'] },
  { word: 'Strong lock', fill: '#22C55E', ink: '#16803C' },
] as const;

/**
 * The "lock power" meter under a new password (canvas board "Sign up: card complete"): the lock picture, three parts
 * that fill as it gets stronger, and one word for how strong it is.
 */
export function PasswordStrength({ password }: { password: string }) {
  const level = lockLevel(password);
  const look = LOCK[level];
  const empty = password.length === 0;
  return (
    <View className="flex-row items-center gap-2.5 px-1" accessible accessibilityLabel={empty ? 'Use at least 8 characters' : `Password strength: ${look.word.toLowerCase()}`}>
      <Image source={gamePicture('lock')} contentFit="contain" style={{ width: 24, height: 24, opacity: empty ? 0.5 : 1 }} accessible={false} />
      <View className="flex-1 flex-row gap-1">
        {[1, 2, 3].map((n) => (
          <View key={n} className="h-2 flex-1 rounded-full" style={{ backgroundColor: !empty && (n <= level || (level === 0 && n === 1)) ? look.fill : colors['surface-container-highest'] }} />
        ))}
      </View>
      <Text variant="label-md" weight="900" style={{ color: empty ? colors['on-surface-variant'] : look.ink }}>
        {empty ? 'Use 8+ characters' : look.word}
      </Text>
    </View>
  );
}
