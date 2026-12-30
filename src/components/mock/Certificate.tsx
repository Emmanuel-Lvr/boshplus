import type { RefObject } from 'react';
import { View, type HostInstance } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import type { Run } from '@/components/invite/run';
import { T } from '@/components/kit';
import { EASE, kf } from '@/components/moments/kit';
import { PopIn } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { CARD_SITE } from '@/lib/share-card';

import { Medal } from './MockArt';

const APath = Animated.createAnimatedComponent(Path);

/** The size the certificate is drawn at; it is saved four times as big. */
export const CERT = { w: 320, h: 350 };
/** It turns over once, the medal drops and swings, and Ollie signs. */
export const CERT_MS = 3000;

const NAME = 'M18 6C6 8 2 24 12 28s20-14 12-20c-4-3-8 2-6 6M32 8c-2 8-3 14-4 20M42 8c-2 8-3 14-3 20M49 16c-1 6-2 8-2 12M50 9v.1M58 22c10-2 8-10 2-8s-6 14 2 14c12 0 16-10 24-10s4 8 12 6 10-4 16-6';
const INK = 300;

/** Always on white, in the light colours: it is a picture that leaves the app. */
export function Certificate({ shot, run, name, line, detail, chips }: { shot?: RefObject<HostInstance | null>; run: Run; name: string; line: string; detail: string; chips: { key: string; label: string; bg: string; ink: string }[] }) {
  const t = useT();
  const medal = useAnimatedStyle(() => ({
    transform: [
      { translateY: kf(run.t.value, CERT_MS, [[22, -320], [42, 0]], EASE.back) },
      { rotate: `${kf(run.t.value, CERT_MS, [[22, 40], [42, -8], [56, 6], [70, -4], [84, 2], [96, 0]], EASE.inOut)}deg` },
    ],
  }));
  const pen = useAnimatedProps(() => {
    const k = kf(run.t.value, CERT_MS, [[42, 0], [92, 1]], EASE.inOut);
    return { strokeDashoffset: INK * (1 - k), opacity: k > 0 ? 1 : 0 };
  });
  return (
    <View ref={shot} collapsable={false} style={{ width: CERT.w, height: CERT.h, borderRadius: 20, borderWidth: 7, borderColor: '#7c4dff', backgroundColor: '#ffffff', alignItems: 'center', overflow: 'hidden' }}>
      <View style={{ position: 'absolute', left: 7, right: 7, top: 7, bottom: 7, borderWidth: 2, borderStyle: 'dashed', borderColor: '#cfc6f5', borderRadius: 10 }} />
      <T size={21} lh={27} w="900" color="#4a2bd1" center numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1} style={{ marginTop: 22, paddingHorizontal: 18 }}>
        {t('mock.certName')}
      </T>
      <T size={14} lh={19} w="700" color="#4b4b66" center numberOfLines={2} maxFontSizeMultiplier={1} style={{ marginTop: 6, paddingHorizontal: 22 }}>
        {detail}
      </T>
      <T size={38} lh={46} w="900" color="#191930" center numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1} style={{ marginTop: 6, paddingHorizontal: 22 }}>
        {name}
      </T>
      <T size={16} lh={22} w="800" color="#191930" center maxFontSizeMultiplier={1} style={{ paddingHorizontal: 26 }}>
        {line}
      </T>
      <View style={{ marginTop: 10, height: 38, flexDirection: 'row', gap: 8 }}>
        {chips.map((c) => (
          <PopIn key={c.key}>
            <View style={{ height: 36, paddingHorizontal: 14, borderRadius: 13, backgroundColor: c.bg, justifyContent: 'center' }}>
              <T size={18} lh={24} w="900" color={c.ink} maxFontSizeMultiplier={1}>
                {c.label}
              </T>
            </View>
          </PopIn>
        ))}
      </View>
      <View style={{ position: 'absolute', left: 20, bottom: 18 }}>
        <Svg width={120} height={36} viewBox="0 0 120 36">
          <APath d={NAME} fill="none" stroke="#191930" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={`${INK} ${INK}`} animatedProps={pen} />
        </Svg>
        <T size={13} lh={17} w="700" color="#4b4b66" maxFontSizeMultiplier={1}>
          Ollie, BoshPlus
        </T>
        <T size={11} lh={14} w="700" color="#4b4b66" maxFontSizeMultiplier={1}>
          {CARD_SITE}
        </T>
      </View>
      <Animated.View style={[{ position: 'absolute', right: 18, bottom: 16, transformOrigin: '50% 0%' }, medal]}>
        <Medal size={84} />
      </Animated.View>
    </View>
  );
}
