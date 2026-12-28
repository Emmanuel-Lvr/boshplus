import { Image, type ImageSource } from 'expo-image';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Btn, Col, Foot, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { TitleRow } from '@/components/kit/SoftParts';
import { PopIn } from '@/components/ui/motion';

import { Screen } from './Screen';

interface CalmAction {
  label: string;
  onPress: () => void;
}

/** A page with nothing to do on it (an empty pile, nothing due): Ollie, one line, why, and a way on. */
export function CalmScreen({ title, onBack, backIcon, backLabel, image, heading, body, extra, primary, secondary }: { title: string; onBack: () => void; backIcon?: string; backLabel?: string; image: ImageSource | number; heading: string; body: string; extra?: ReactNode; primary: CalmAction; secondary?: CalmAction }) {
  const s = soft();
  return (
    <Screen
      tabBar={false}
      background={s.page}
      bottomPad={24}
      footerBackground={s.page}
      footerShadow="none"
      footer={
        <Foot style={{ backgroundColor: s.page, borderTopColor: s.lip }}>
          <Col gap={10}>
            <Btn tone="violet" label={primary.label} trailingIcon="arrow_forward" onPress={primary.onPress} />
            {secondary ? <Btn tone="lilac" label={secondary.label} onPress={secondary.onPress} /> : null}
          </Col>
        </Foot>
      }
    >
      <TitleRow title={title} onBack={onBack} icon={backIcon} label={backLabel} />
      <View style={{ alignItems: 'center', paddingHorizontal: 24, paddingTop: 36 }}>
        <PopIn>
          <Image source={image} contentFit="contain" style={{ width: 200, height: 200 }} accessible={false} accessibilityIgnoresInvertColors />
        </PopIn>
        <T k="h1" size={28} lh={34} center accessibilityRole="header" style={{ marginTop: 18 }}>
          {heading}
        </T>
        <T size={16} lh={24} center color={kp().sub} style={{ marginTop: 10, maxWidth: 320 }}>
          {body}
        </T>
        {extra ? <View style={{ marginTop: 20 }}>{extra}</View> : null}
      </View>
    </Screen>
  );
}
