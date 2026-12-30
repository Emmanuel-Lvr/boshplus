import { Image } from 'expo-image';
import type { RefObject } from 'react';
import { View, type HostInstance } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { images } from '@/assets';
import { T } from '@/components/kit';
import { withDash } from '@/invite/code';
import { CARD_WORDS } from '@/invite/message';
import { CARD_SITE } from '@/lib/share-card';
import type { Language } from '@/store/settings';

/** The picture a student sends with their code, in three looks. Drawn at this size and saved four times as big. */
export const CARD = { w: 326, h: 190 };

export type CardLook = 'bosh' | 'toghu' | 'night';
export const LOOKS: readonly CardLook[] = ['bosh', 'toghu', 'night'];

const BACK: Record<CardLook, string> = { bosh: '#7c4dff', toghu: '#17131f', night: '#0f2b5c' };
const OWL = { bosh: images.friends, toghu: images.celebrate, night: images.reading };

/** One row of the woven Toghu border: diamonds in red, cream, orange and gold. */
function toghuRow(y: number) {
  const colours = ['#c8102e', '#f4e6c8', '#e88a1a', '#e8b01a'];
  return Array.from({ length: 14 }, (_, i) => {
    const x = i * 25 + 1;
    return (
      <Path key={`${y}-${i}`} d={`M${x + 12} ${y}l12 12-12 12-12-12z`} fill={colours[i % 4]} />
    );
  });
}

function Backdrop({ look }: { look: CardLook }) {
  return (
    <Svg width={CARD.w} height={CARD.h} style={{ position: 'absolute', left: 0, top: 0 }}>
      {look === 'bosh' ? (
        <>
          <Circle cx={292} cy={30} r={92} fill="#8f67ff" />
          <Circle cx={262} cy={186} r={76} fill="#6a3bef" />
          <Circle cx={18} cy={8} r={30} fill="#8f67ff" />
        </>
      ) : look === 'toghu' ? (
        <>
          {toghuRow(-12)}
          {toghuRow(178)}
          <Path d="M0 17l13-5 13 5 13-5 13 5 13-5 13 5 13-5 13 5 13-5 13 5 13-5 13 5 13-5 13 5 13-5 13 5 13-5 13 5 13-5 13 5 13-5 13 5 13-5 13 5 13-5 13 5" stroke="#f4e6c8" strokeWidth={2} fill="none" />
        </>
      ) : (
        <>
          <Circle cx={280} cy={38} r={20} fill="#ffe9a8" />
          <Circle cx={272} cy={33} r={17} fill="#0f2b5c" />
          {[[30, 24], [84, 14], [150, 30], [206, 16], [236, 58], [120, 52], [308, 84]].map(([x, y], i) => (
            <Circle key={i} cx={x} cy={y} r={i % 2 ? 1.6 : 2.4} fill="#ffffff" />
          ))}
          <Path d="M0 160c50-34 96-34 150-12s110 14 176-22v64H0z" fill="#163a78" />
          <Path d="M0 176c60-18 130-20 190-6s100 2 136-10v30H0z" fill="#0b2148" />
        </>
      )}
    </Svg>
  );
}

export function InviteCard({ code, look, language, shot }: { code: string; look: CardLook; language: Language; shot?: RefObject<HostInstance | null> }) {
  const words = CARD_WORDS[language];
  return (
    <View ref={shot} collapsable={false} style={{ width: CARD.w, height: CARD.h, backgroundColor: BACK[look], overflow: 'hidden' }}>
      <Backdrop look={look} />
      <View style={{ position: 'absolute', left: 18, top: look === 'toghu' ? 26 : 20, width: 186, gap: 8 }}>
        <T size={24} lh={28} w="900" color="#ffffff" maxFontSizeMultiplier={1}>
          {words.line}
        </T>
        <View style={{ alignSelf: 'flex-start', height: 40, paddingHorizontal: 13, borderRadius: 12, backgroundColor: '#ffffff', justifyContent: 'center' }}>
          <T size={21} lh={27} w="900" color="#2f1a99" maxFontSizeMultiplier={1} style={{ letterSpacing: 0.8 }}>
            {withDash(code)}
          </T>
        </View>
        <T size={15} lh={20} w="900" color={look === 'bosh' ? '#ffffff' : '#ffd968'} maxFontSizeMultiplier={1}>
          {words.days}
        </T>
        <T size={11} lh={14} w="800" color="#ffffff" maxFontSizeMultiplier={1}>
          {CARD_SITE}
        </T>
      </View>
      <Image source={OWL[look]} contentFit="contain" style={{ position: 'absolute', right: 6, bottom: look === 'toghu' ? 16 : 4, width: 128, height: 142 }} accessible={false} />
    </View>
  );
}
