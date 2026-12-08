import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { images } from '@/assets';
import { MascotImage } from '@/components/ollie/MascotImage';
import { IntroHeader, IntroShell, IntroTitle } from '@/components/onboarding/IntroShell';
import { Col, K, KCard, KPill, Ms, Pop, Pulse, Row, T, kp } from '@/components/kit';
import { GameIcon } from '@/components/ui/GameIcon';
import { ICON_ART } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';

const Node = ({ state, children }: { state: 'done' | 'lock'; children?: never }) => {
  const p = kp();
  const done = state === 'done';
  return (
    <View style={{ width: 64, height: 64, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? K.mint : p.track, boxShadow: `0 5px 0 0 ${done ? '#15803d' : p.line}` }}>
      {done ? <Ms name="check" fill size={28} color="#ffffff" /> : <GameIcon name="lock" size={30} />}
    </View>
  );
};

/** Intro 2 of 4: the quest path, with one stage the student can tap to see what finishing a lesson feels like. */
export default function IntroPathScreen() {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const { width } = useWindowDimensions();
  const [started, setStarted] = useState(false);
  // The zigzag steps in by 44 px a row; on a narrow phone it steps in less.
  const step = Math.min(44, Math.max(16, (width - 32 - 28 - 64 - 170) / 2));
  const tap = () => {
    haptic.success();
    playSound('select');
    setStarted((s) => !s);
  };

  const art = (
    <KCard style={{ padding: 14, gap: 12, width: '100%' }}>
      <Row between>
        <T k="tag" color={p.primary}>
          {t('intro.pathUnit')}
        </T>
        <KPill xp icon="bolt" label={`${started ? 30 : 20} XP`} />
      </Row>
      <T k="h3">{t('intro.pathUnitTitle')}</T>

      <Row gap={12} style={{ minHeight: 64 }}>
        <Node state="done" />
        <Col>
          <T w="800">{t('intro.pathDone1')}</T>
          <T k="sm" w="700" color={K.mint}>
            {t('intro.stageDone')}
          </T>
        </Col>
      </Row>
      <Row gap={12} style={{ minHeight: 64, marginLeft: step }}>
        <Node state="done" />
        <Col f1>
          <T w="800">{t('intro.pathDone2')}</T>
          <T k="sm" w="700" color={K.mint}>
            {t('intro.stageDone')}
          </T>
        </Col>
      </Row>
      <Row gap={12} style={{ minHeight: 64, marginLeft: step * 2 }}>
        <View style={{ width: 64, height: 64 }}>
          {started ? null : <Pulse size={64} spread={8} />}
          <Pressable accessibilityRole="button" accessibilityLabel={t('intro.pathStart')} accessibilityState={{ checked: started }} onPress={tap}>
            {({ pressed }) => (
              <View
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 999,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: started ? K.mint : K.blue,
                  transform: [{ translateY: pressed ? 5 : 0 }],
                  boxShadow: pressed ? undefined : `0 5px 0 0 ${started ? '#15803d' : '#2741d9'}`,
                }}
              >
                <Ms name={started ? 'check' : 'play_arrow'} fill size={28} color="#ffffff" />
              </View>
            )}
          </Pressable>
        </View>
        <Col gap={2} f1>
          {started ? (
            <Pop key="xp">
              <KPill xp icon="bolt" label="+10 XP" style={{ alignSelf: 'flex-start' }} />
            </Pop>
          ) : (
            <View style={{ alignSelf: 'flex-start', height: 24, paddingHorizontal: 8, borderRadius: 8, backgroundColor: K.blue, justifyContent: 'center' }}>
              <T k="tag" color="#ffffff" maxFontSizeMultiplier={1}>
                {t('intro.pathTap')}
              </T>
            </View>
          )}
          <T w="800" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {t('intro.pathNext')}
          </T>
          <T k="sm" color={started ? K.mint : p.sub}>
            {started ? t('intro.pathDone') : t('intro.pathNextMeta')}
          </T>
        </Col>
      </Row>
      <Row gap={12} style={{ minHeight: 64, marginLeft: step }}>
        <Node state="lock" />
        <Col f1>
          <T w="800" color={p.mute}>
            {t('intro.pathLocked')}
          </T>
          <T k="sm" color={p.mute}>
            {t('intro.stageLocked')}
          </T>
        </Col>
      </Row>
      <Row gap={12} style={{ minHeight: 64 }}>
        <MascotImage source={images.reading} contentFit="contain" style={{ width: 72, height: 72 }} accessibilityLabel={t('intro.pathArt')} />
        <Col gap={2} f1>
          <KPill tone="rose" art={ICON_ART['level-boss']} label={t('intro.boss')} style={{ alignSelf: 'flex-start' }} />
          <T k="sm" color={p.sub}>
            {t('intro.bossBody')}
          </T>
        </Col>
      </Row>
    </KCard>
  );
  return (
    <IntroShell
      header={<IntroHeader step={2} onBack={() => router.back()} onSkip={() => router.push('/(auth)/journey')} />}
      art={art}
      title={<IntroTitle title={t('intro.pathTitle')} />}
      body={t('intro.pathBody')}
      cta={t('intro.continue')}
      onCta={() => router.push('/(auth)/intro-tutor')}
    />
  );
}
