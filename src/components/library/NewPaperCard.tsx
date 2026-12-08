import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { images } from '@/assets';
import { Chip, Col, K, KCard, Ms, Row, T, kp } from '@/components/kit';
import { useT } from '@/i18n';

export interface NewPaperOption {
  subjectId: string;
  name: string;
  /** The number the next paper in this series gets. */
  number: number;
  /** Needs Premium before it can be written. */
  locked: boolean;
}

export interface NewPaperCardProps {
  options: NewPaperOption[];
  /** The subject being written right now, or null. */
  writing: string | null;
  onWrite: (option: NewPaperOption) => void;
}

/** Asks Ollie to write a new exam-style paper (board "Papers"): a violet card that opens the student's subjects to pick from. */
export function NewPaperCard({ options, writing, onWrite }: NewPaperCardProps) {
  const t = useT();
  const p = kp();
  const [open, setOpen] = useState(false);
  const active = options.find((o) => o.subjectId === writing);
  const busy = writing !== null;
  return (
    <KCard onPress={() => setOpen((v) => !v)} accessibilityLabel={`${t('ec.askOllie')}. ${t('ec.askOllieBody')}`} accessibilityState={{ expanded: open }} borderColor={K.violet} lipColor={K.violet} style={{ gap: 12 }}>
      <Row gap={12}>
        <Image source={images.thinking} contentFit="contain" style={{ width: 64, height: 64 }} accessibilityLabel={t('papers.ollieThinking')} />
        <Col gap={2} f1>
          <T k="tag" color={p.violetInk}>
            {t('ec.newPaper')}
          </T>
          <T w="800">{t('ec.askOllie')}</T>
          <T k="sm" color={p.sub}>
            {t('ec.askOllieBody')}
          </T>
        </Col>
        <Ms name={open ? 'expand_less' : 'auto_awesome'} color={K.violet} />
      </Row>
      {busy ? (
        <View accessibilityRole="progressbar" accessibilityLabel={t('papers.writingA11y', { subject: active?.name ?? '' })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: p.halo }}>
          <ActivityIndicator color={K.violet} />
          <T w="700" style={{ flex: 1 }}>
            {t('papers.writing', { subject: active?.name ?? '' })}
          </T>
        </View>
      ) : open ? (
        <Col gap={8}>
          <T k="lbl" color={p.sub}>
            {t('ec.pickSubject')}
          </T>
          <Row gap={8} wrap>
            {options.map((o) => (
              <Chip key={o.subjectId} icon={o.locked ? 'lock' : 'add'} label={t('papers.paperN', { subject: o.name, n: o.number })} accessibilityLabel={t(o.locked ? 'papers.writeA11yLocked' : 'papers.writeA11y', { subject: o.name, n: o.number })} onPress={() => onWrite(o)} />
            ))}
          </Row>
        </Col>
      ) : null}
    </KCard>
  );
}
