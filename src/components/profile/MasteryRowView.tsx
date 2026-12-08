import { useRouter } from 'expo-router';

import { SubjectTile } from '@/components/exam-centre/SubjectTile';
import { Bar, Col, RowI, Row, T, kp, type Tone } from '@/components/kit';
import type { MasteryRow } from '@/data/profile';
import { useT } from '@/i18n';

const TONES: Tone[] = ['blue', 'violet', 'pink', 'orange', 'teal', 'lime'];

/**
 * One subject on the Profile screen (board "Profile"): a tinted icon, its name and percentage, and a thin bar. A subject that
 * needs work shows its bar in rose. Names are long ("Mathematics (GCE A-Level)"), so the name wraps and the percentage never shrinks.
 */
export function MasteryRowView({ row: m, index = 0, last }: { row: MasteryRow; index?: number; last?: boolean }) {
  const t = useT();
  const p = kp();
  const router = useRouter();
  return (
    <RowI last={last} onPress={() => router.navigate('/learn')} accessibilityLabel={t('pf.masteryA11y', { name: m.name, pct: m.pct, detail: `${m.badge}. ${m.quiz}. ${m.detailLeft}: ${m.detailRight}` })}>
      <SubjectTile subjectId={m.subjectId ?? ''} tone={TONES[index % TONES.length]} fallback="menu_book" />
      <Col gap={6} f1>
        <Row between gap={8}>
          <T w="800" numberOfLines={2} style={{ flex: 1 }}>
            {m.name}
          </T>
          <T k="lbl" color={m.weak ? p.roseInk : p.text}>
            {m.pct}%
          </T>
        </Row>
        <Bar thin value={m.pct} color={m.weak ? '#FF4D6D' : m.fill} />
        <T k="sm" color={p.sub} numberOfLines={1}>
          {m.badge} · {m.detailRight}
        </T>
      </Col>
    </RowI>
  );
}
