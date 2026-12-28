import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { images } from '@/assets';
import { Col, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Eyebrow, RoundBtn, SoftCard, TipCard, TopRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { Float } from '@/components/ui/motion';
import { useT, type Translate } from '@/i18n';
import type { PreparedSet } from '@/questions/session';
import type { EnsureStatus } from '@/questions/service';

const STEP_MS = 2400;

/**
 * Shown while the AI writes (or checks) the questions for a quiz. The three steps are the real pipeline (read the material, write
 * the questions, check every answer a second time); they advance on a timer, because the server reports no progress, and the last
 * one keeps working until the questions arrive. Never a percentage, which would be a made-up number. `about` names what the quiz
 * is on, and `tip` is a line of the student's own lesson to read while they wait.
 */
export function QuizPreparing({ lesson, unit, revise = false, about, tip }: { lesson: boolean; unit: boolean; revise?: boolean; about?: string; tip?: string }) {
  const t = useT();
  const title = t(revise ? 'qp.revise' : lesson ? 'qp.lesson' : unit ? 'qp.unit' : 'qp.daily');
  const steps = [t(revise ? 'qp.readRevise' : lesson ? 'qp.readLesson' : unit ? 'qp.readUnit' : 'qp.readDaily'), t('qp.write'), t('qp.checkTwice')];
  const [active, setActive] = useState(0);
  useEffect(() => {
    if (active >= steps.length - 1) return;
    const id = setTimeout(() => setActive((n) => n + 1), STEP_MS);
    return () => clearTimeout(id);
  }, [active, steps.length]);

  const p = kp();
  const s = soft();
  const router = useRouter();
  return (
    <Screen tabBar={false} background={s.page} bottomPad={24}>
      <TopRow>
        <RoundBtn icon="close" label={t('qz.close')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </TopRow>
      <View style={{ paddingHorizontal: 16, gap: 18 }}>
        <Col gap={4} center>
          <Float>
            <Image source={images.reading} contentFit="contain" style={{ width: 160, height: 166, marginBottom: 8 }} accessible={false} />
          </Float>
          {about ? <Eyebrow>{about}</Eyebrow> : null}
          <T k="h1" lh={32} center accessibilityRole="header" style={{ maxWidth: 300 }}>
            {title}
          </T>
        </Col>
        <SoftCard style={{ paddingVertical: 10 }}>
          <View accessible accessibilityRole="progressbar" accessibilityLabel={`${title}. ${steps[active]}`}>
            {steps.map((label, i) => {
              const done = i < active;
              const current = i === active;
              return (
                <Row key={label} gap={12} style={{ minHeight: 44 }}>
                  <View style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}>
                    {done ? <ArtIcon name="ui-done" size={28} /> : current ? <ActivityIndicator size="small" color="#7c4dff" /> : <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 3, borderColor: s.lip }} />}
                  </View>
                  <T w={current ? '900' : '700'} size={16} lh={21} color={done || current ? p.text : p.sub} style={{ flex: 1 }}>
                    {label}
                  </T>
                </Row>
              );
            })}
          </View>
        </SoftCard>
        {tip ? <TipCard label={t('qp.wait')} text={tip} /> : null}
        <T k="sm" size={14} lh={20} center color={p.sub} style={{ paddingHorizontal: 24 }}>
          {t('qp.madeFor')}
        </T>
      </View>
    </Screen>
  );
}

/** Where a quiz's questions came from: written by AI and double-checked, or the built-in backup set (and why). */
export function sourceLabel(source: PreparedSet['source'], status: EnsureStatus, t: Translate): string {
  if (source === 'ai') return t('qp.srcAi');
  if (source === 'mixed') return t('qp.srcMixed');
  return t(status === 'offline' ? 'qp.srcOffline' : status === 'no-consent' ? 'qp.srcNoAi' : 'qp.srcBackup');
}
