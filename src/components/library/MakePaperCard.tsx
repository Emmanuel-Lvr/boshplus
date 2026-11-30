import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { subjectArt } from '@/academic/subject-art';
import { images } from '@/assets';
import { artForSubjectName } from '@/components/hnd/HndUi';
import { Col, Hero, K, KCard, Row, T, kp } from '@/components/kit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';

import type { NewPaperOption } from './NewPaperCard';

/** The lengths the Exam Centre's paper writer takes (exam-create's 10, 20 or 40 questions, at its usual 2 minutes each). */
export const PAPER_LENGTHS = [
  { id: 'quick', count: 10, minutes: 20 },
  { id: 'standard', count: 20, minutes: 40 },
  { id: 'long', count: 40, minutes: 80 },
] as const;
export type PaperLength = (typeof PAPER_LENGTHS)[number];

export interface MakePaperCardProps {
  options: NewPaperOption[];
  /** The subject being written right now, or null. */
  writing: string | null;
  /** Show the "how long" step: only where the writer can make papers of different lengths (the Exam Centre). */
  lengths: boolean;
  /** The student's exam, for "not an official … paper". */
  short: string;
  onWrite: (option: NewPaperOption, length: PaperLength | null) => void;
}

/**
 * Board "Papers": a dark card where the student picks a subject (and, in the Exam Centre, a length) and Ollie writes the paper.
 * Says plainly that it is written from the syllabus, not an official paper.
 */
export function MakePaperCard({ options, writing, lengths, short, onWrite }: MakePaperCardProps) {
  const t = useT();
  const p = kp();
  const [subjectId, setSubjectId] = useState(options[0]?.subjectId ?? '');
  const [lengthId, setLengthId] = useState<PaperLength['id']>('quick');
  const option = options.find((o) => o.subjectId === subjectId) ?? options[0];
  const length = PAPER_LENGTHS.find((l) => l.id === lengthId) ?? PAPER_LENGTHS[0];
  const busy = writing !== null;
  if (!option) return null;

  const cta = lengths ? t('mp.writeCount', { n: length.count }) : option.locked ? t('mp.unlock', { n: option.number }) : t('mp.write', { subject: option.name, n: option.number });

  return (
    <Hero style={{ gap: 14 }}>
      <Row gap={12}>
        <Image source={images.thinking} contentFit="contain" style={{ width: 64, height: 64 }} accessibilityIgnoresInvertColors />
        <Col gap={2} f1>
          <T k="tag" color={K.gold}>
            {t('mp.tag')}
          </T>
          <T k="h3" color="#ffffff" accessibilityRole="header">
            {t('mp.title')}
          </T>
        </Col>
      </Row>

      {options.length > 1 ? (
        <Col gap={8}>
          <T k="tag" color={p.heroSub}>
            {t('mp.subject')}
          </T>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {options.map((o) => {
              const on = o.subjectId === option.subjectId;
              return (
                <Pressable
                  key={o.subjectId}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={o.name}
                  onPress={() => setSubjectId(o.subjectId)}
                  style={{ width: '48.5%', flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 14, borderWidth: 2, borderColor: on ? K.gold : 'transparent', backgroundColor: on ? '#ffffff' : 'rgba(255,255,255,0.1)', boxShadow: on ? `0 3px 0 0 ${K.goldEdge}` : undefined }}
                >
                  <ArtIcon name={subjectArt(o.subjectId) ?? artForSubjectName(o.name) ?? 'plan-paper'} size={32} />
                  <T w="900" size={14} lh={18} color={on ? '#191930' : '#ffffff'} numberOfLines={2} style={{ flex: 1 }}>
                    {o.name}
                  </T>
                </Pressable>
              );
            })}
          </View>
        </Col>
      ) : null}

      {lengths ? (
        <Col gap={8}>
          <T k="tag" color={p.heroSub}>
            {options.length > 1 ? t('mp.length') : t('mp.lengthOnly')}
          </T>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 6, padding: 4, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.1)' }}>
            {PAPER_LENGTHS.map((l) => {
              const on = l.id === length.id;
              return (
                <Pressable
                  key={l.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={t('mp.lengthA11y', { n: l.count, m: l.minutes })}
                  onPress={() => setLengthId(l.id)}
                  style={{ flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 52, borderRadius: 12, backgroundColor: on ? '#ffffff' : 'transparent', boxShadow: on ? '0 3px 0 0 #c3c7ff' : undefined }}
                >
                  <T w="900" size={14} lh={18} color={on ? '#191930' : '#ffffff'}>
                    {t(`mp.len.${l.id}`)}
                  </T>
                  <T k="sm" w="700" size={11} lh={14} color={on ? p.sub : p.heroSub}>
                    {t('mp.lenNote', { n: l.count, m: l.minutes })}
                  </T>
                </Pressable>
              );
            })}
          </View>
        </Col>
      ) : (
        <T k="sm" color={p.heroSub}>
          {t('mp.sizeLocal')}
        </T>
      )}

      {busy ? (
        <View accessibilityRole="progressbar" accessibilityLabel={t('papers.writingA11y', { subject: option.name })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.12)' }}>
          <ActivityIndicator color={K.gold} />
          <T w="700" color="#ffffff" style={{ flex: 1 }}>
            {t('papers.writing', { subject: options.find((o) => o.subjectId === writing)?.name ?? option.name })}
          </T>
        </View>
      ) : (
        <KCard bg={K.gold} borderColor={K.gold} lipColor={K.goldEdge} onPress={() => onWrite(option, lengths ? length : null)} accessibilityLabel={cta} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 54, paddingVertical: 10 }}>
          <ArtIcon name={option.locked && !lengths ? 'ui-lock' : 'exam-ai-write'} size={26} />
          <T w="900" size={16} color="#14142B" numberOfLines={1} style={{ flexShrink: 1 }}>
            {cta}
          </T>
        </KCard>
      )}
      <T k="sm" size={12} lh={16} color={p.heroSub} center>
        {t('mp.note', { short })}
      </T>
    </Hero>
  );
}
