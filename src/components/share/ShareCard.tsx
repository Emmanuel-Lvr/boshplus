import { Image, type ImageProps } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View, type TextStyle } from 'react-native';

import { images } from '@/assets';
import { Text } from '@/components/ui/Text';
import type { FontWeight } from '@/theme';
import { milestonePose, milestoneTheme } from '@/data/streak-milestones';
import { useT } from '@/i18n';
import { CARD_H, CARD_SITE, CARD_W } from '@/lib/share-card';

/** The brand blue, top to bottom. A card is a picture, so it keeps the same colours in dark mode. */
const BRAND: [string, string, string] = ['#3d5afe', '#183ce6', '#0b1d8f'];
const GOLD = '#FFDF9A';

/** Text at a fixed size: the picture must look the same whatever the phone's font-size setting. */
function CardText({ size, weight = '800', color = '#FFFFFF', style, children }: { size: number; weight?: FontWeight; color?: string; style?: TextStyle; children: ReactNode }) {
  return (
    <Text weight={weight} allowFontScaling={false} style={[{ color, fontSize: size, lineHeight: Math.round(size * 1.2), textAlign: 'center' }, style]}>
      {children}
    </Text>
  );
}

/** What every card shares: the gradient, the logo at the top and the website at the bottom. */
function CardFrame({ background, footer, children }: { background: [string, string, string]; footer: string; children: ReactNode }) {
  return (
    <View style={{ width: CARD_W, height: CARD_H, backgroundColor: background[1] }}>
      <LinearGradient colors={background} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
      <View style={{ flex: 1, alignItems: 'center', paddingHorizontal: 28, paddingTop: 40, paddingBottom: 28 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Image source={images.logo} contentFit="contain" style={{ width: 36, height: 36 }} />
          <CardText size={22} weight="900">
            BoshPlus
          </CardText>
        </View>
        <View style={{ flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' }}>{children}</View>
        <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: 2, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.14)', paddingHorizontal: 16, paddingVertical: 12 }}>
          <CardText size={15}>{footer}</CardText>
          <CardText size={14} weight="700" color="rgba(255,255,255,0.85)">
            {CARD_SITE}
          </CardText>
        </View>
      </View>
    </View>
  );
}

export type PaperVerdict = 'great' | 'good' | 'keep';

/** The same bands as the results screen: 80% and up, 50% and up, below. */
export const paperVerdict = (pct: number): PaperVerdict => (pct >= 80 ? 'great' : pct >= 50 ? 'good' : 'keep');

const VERDICT_POSE: Record<PaperVerdict, ImageProps['source']> = { great: images.trophy, good: images.tutor, keep: images.reading };

/** A finished paper: "Physics · O Level · 2019", Ollie, the score and a kind verdict. */
export function PaperShareCard({ paper, correct, total }: { paper: string; correct: number; total: number }) {
  const t = useT();
  const verdict = paperVerdict(Math.round((correct / total) * 100));
  return (
    <CardFrame background={BRAND} footer={t('share.paper.footer')}>
      <View style={{ borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 14, paddingVertical: 6 }}>
        <CardText size={13} weight="800" style={{ letterSpacing: 0.6, textTransform: 'uppercase' }}>
          {paper}
        </CardText>
      </View>
      <Image source={VERDICT_POSE[verdict]} contentFit="contain" style={{ width: 200, height: 210, marginTop: 18 }} />
      <CardText size={84} weight="900" style={{ lineHeight: 96, marginTop: 6 }}>
        {`${correct}/${total}`}
      </CardText>
      <CardText size={30} weight="900" color={GOLD}>
        {t(`share.paper.${verdict}`)}
      </CardText>
    </CardFrame>
  );
}

/** A streak milestone, in that milestone's own colours and with its pose of Ollie. */
export function StreakShareCard({ days }: { days: number }) {
  const t = useT();
  const theme = milestoneTheme(days);
  return (
    <CardFrame background={theme.background} footer={t('share.streak.footer')}>
      <Image source={milestonePose(days).source} contentFit="contain" style={{ width: 210, height: 220 }} />
      <CardText size={120} weight="900" color={theme.numberTop} style={{ lineHeight: 132, marginTop: 4, textShadowColor: theme.shadow, textShadowOffset: { width: 0, height: 4 }, textShadowRadius: 0 }}>
        {days}
      </CardText>
      <View style={{ borderRadius: 10, backgroundColor: theme.ribbonBottom, paddingHorizontal: 18, paddingVertical: 6 }}>
        <CardText size={20} weight="900" color={theme.buttonInk} style={{ letterSpacing: 1 }}>
          {t('share.streak.days')}
        </CardText>
      </View>
      <CardText size={22} weight="800" style={{ marginTop: 18 }}>
        {t('share.streak.title', { n: days })}
      </CardText>
    </CardFrame>
  );
}
