import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { evaluate } from '@/studytools/math/expression';
import { formatNumber } from '@/studytools/math/format';
import { useStudyToolsStore } from '@/studytools/store';
import { colors } from '@/theme';

/**
 * A one-line calculator on the toolbox home: type a sum and the answer appears as you type. "Open" carries the sum into the
 * full calculator (which works it out for you there), so a quick check never needs the keypad.
 */
export function QuickCalc() {
  const router = useRouter();
  const angle = useStudyToolsStore((s) => s.calcAngle);
  const [text, setText] = useState('');
  const trimmed = text.trim();
  const result = trimmed === '' ? null : evaluate(trimmed.replace(/\*/g, '×').replace(/\//g, '÷'), { angle });
  const showAnswer = result?.ok === true && !/^[-−]?\d*\.?\d*$/.test(trimmed);

  const open = () => {
    haptic.tap();
    router.push({ pathname: '/study-tools/calculator', params: { expr: trimmed } });
  };

  return (
    <View className="gap-1.5 rounded-2xl bg-surface-container-lowest p-space-sm" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
      <View className="flex-row items-center gap-2">
        <View className="h-10 w-10 items-center justify-center rounded-xl bg-primary-fixed">
          <Icon name="bolt" size={22} color={colors.primary} />
        </View>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Quick calculation: 8 × 15"
          placeholderTextColor={colors.outline}
          accessibilityLabel="Quick calculation"
          autoCapitalize="none"
          autoCorrect={false}
          // A sum, never a login: without this iOS can offer a saved or "strong" password here right after sign-up.
          textContentType="none"
          autoComplete="off"
          spellCheck={false}
          returnKeyType="go"
          onSubmitEditing={() => trimmed !== '' && open()}
          maxLength={80}
          className="min-w-0 flex-1 py-2.5 text-on-surface"
          style={{ fontFamily: 'NunitoSans_700Bold', fontSize: 16 }}
        />
        {text.length > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear the quick calculation" onPress={() => setText('')} hitSlop={8} className="h-9 w-9 items-center justify-center rounded-full">
            <Icon name="cancel" size={20} color={colors['on-surface-variant']} />
          </Pressable>
        ) : null}
      </View>
      {showAnswer && result?.ok ? (
        <View className="flex-row items-center justify-between gap-2 px-1 pb-0.5">
          <Text variant="headline-sm" accessibilityLiveRegion="polite" numberOfLines={1} className="min-w-0 flex-1 text-primary">
            = {formatNumber(result.value)}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Open this calculation in the calculator" onPress={open} className="min-h-[36px] flex-row items-center gap-1 rounded-full bg-primary-fixed px-3">
            <Text variant="label-md" weight="800" className="text-primary">
              Open
            </Text>
            <Icon name="arrow_forward" size={16} color={colors.primary} />
          </Pressable>
        </View>
      ) : trimmed !== '' && result && !result.ok && trimmed.length > 2 ? (
        <Text variant="label-sm" className="px-1 pb-0.5 text-on-surface-variant" accessibilityLiveRegion="polite">
          {result.error.message}
        </Text>
      ) : null}
    </View>
  );
}
