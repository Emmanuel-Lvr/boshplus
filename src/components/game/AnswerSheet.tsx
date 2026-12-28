import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { Col, KPill, Rise, Row, T, kp } from '@/components/kit';
import { PopIn, SheetIn } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { isDark } from '@/theme';

/** The colours of a right or wrong answer: the edge of the sheet, its title, and the box with the reason. */
export function answerInk(right: boolean) {
  const p = kp();
  const dark = isDark();
  const edge = right ? '#11803c' : '#c2183f';
  const title = dark ? (right ? p.mintInk : p.roseInk) : edge;
  return { edge, title, ink: dark ? title : right ? '#0c5f2c' : '#8f0f2d', bg: dark ? (right ? p.mintBg : p.roseBg) : right ? '#dcf7e6' : '#ffe4e9' };
}

/**
 * The answer sheet of the quiz and the daily question: white, with a green or red edge, Ollie and what was right. The screen's
 * footer must have no background of its own while it shows, so the page is seen behind its round corners.
 */
export function AnswerSheet({ right, title, sub, xp, children }: { right: boolean; title: string; sub: string; xp?: number; children: ReactNode }) {
  const t = useT();
  const p = kp();
  const inset = useSafeAreaInsets().bottom;
  const look = answerInk(right);
  return (
    <SheetIn>
      {/* The sheet reaches down through the space the screen keeps for the home bar. */}
      <View style={{ paddingTop: 16, paddingHorizontal: 16, paddingBottom: inset + 8, marginBottom: -inset, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: p.card, boxShadow: `0 -6px 0 0 ${look.edge}` }}>
        <View accessibilityLiveRegion="polite" style={{ gap: 12 }}>
          <Rise delay={50}>
            <Row gap={12}>
              <PopIn delay={120}>
                <Image source={right ? images.celebrate : images.oops} contentFit="contain" style={{ width: 72, height: 72 }} accessibilityLabel={right ? '' : t('qz.oopsA11y')} />
              </PopIn>
              <Col gap={2} f1>
                <T k="h2" size={right ? 21 : 20} lh={26} color={look.title} accessibilityRole="header">
                  {title}
                </T>
                <T k="sm" size={14} lh={19} w="700" color={p.sub}>
                  {sub}
                </T>
              </Col>
              {xp ? (
                <PopIn delay={220}>
                  <KPill xp lg icon="bolt" label={t('qz.xpGain', { xp })} />
                </PopIn>
              ) : null}
            </Row>
          </Rise>
          {children}
        </View>
      </View>
    </SheetIn>
  );
}
