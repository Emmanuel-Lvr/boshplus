import { type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn } from '@/components/kit/SoftParts';
import { useGlide } from '@/components/room/glide';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';

import { stageLook } from './look';

/** The way out on the left, the title in the middle, one thing on the right: it floats on the stage. */
export function StageHeader({ title, onBack, backIcon = 'arrow_back', backLabel, right }: { title?: string; onBack?: () => void; backIcon?: string; backLabel?: string; right?: ReactNode }) {
  const { top } = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 16, top: top + 6, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      {onBack ? <RoundBtn icon={backIcon} label={backLabel ?? ''} onPress={onBack} /> : <View style={{ width: 44 }} />}
      <View pointerEvents="none" style={{ flex: 1, alignItems: 'center' }}>
        {title ? (
          <View style={{ minHeight: 40, maxWidth: '100%', justifyContent: 'center', paddingHorizontal: 16, borderRadius: 20, backgroundColor: kp().card, boxShadow: `0 3px 0 0 ${soft().lip}` }}>
            <T size={16} lh={21} w="900" numberOfLines={1} maxFontSizeMultiplier={1.2} accessibilityRole="header">
              {title}
            </T>
          </View>
        ) : null}
      </View>
      {right ?? <View style={{ width: 44 }} />}
    </View>
  );
}

export interface StageFrameProps {
  title?: string;
  onBack?: () => void;
  backIcon?: string;
  backLabel?: string;
  right?: ReactNode;
  /** The stage at the top, with everything on it. */
  stage: ReactNode;
  /** The words and choices, on a card that comes up over the stage's floor. */
  children?: ReactNode;
  /** The main button, always in reach. */
  footer?: ReactNode;
  /** How far the page moves up while the keyboard is open, so what is being typed stays in view. */
  lift?: number;
  /** Drawn over everything (a picture in flight). */
  over?: ReactNode;
}

/** A page of a quiz battle: the stage on top, a card with the words under it. */
export function StageFrame({ title, onBack, backIcon, backLabel, right, stage, children, footer, lift = 0, over }: StageFrameProps) {
  const { bottom } = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const up = useGlide(keyboard > 0 ? lift : 0, { ms: 250 });
  const page = useAnimatedStyle(() => ({ marginTop: -up.value }));
  const s = soft();
  const column = { width: '100%', maxWidth: 560, alignSelf: 'center' } as const;
  const foot = keyboard > 0 ? keyboard + 10 : Math.max(16, bottom);
  return (
    <View style={{ flex: 1, backgroundColor: stageLook().wall, overflow: 'hidden' }}>
      <Animated.View style={[{ flex: 1 }, page]}>
        {stage}
        <View style={{ flex: 1, marginTop: -16, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: s.page, overflow: 'hidden' }}>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: footer ? 16 : foot + 12 }}>
            <View style={column}>{children}</View>
          </ScrollView>
          {footer ? (
            <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: foot }}>
              <View style={column}>{footer}</View>
            </View>
          ) : null}
        </View>
      </Animated.View>
      <StageHeader title={title} onBack={onBack} backIcon={backIcon} backLabel={backLabel} right={right} />
      {over}
    </View>
  );
}
