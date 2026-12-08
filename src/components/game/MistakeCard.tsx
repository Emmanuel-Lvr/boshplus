import { useState } from 'react';
import { View } from 'react-native';

import { Btn, Col, KCard, KPill, Ms, Row, T, kp } from '@/components/kit';
import { toneFor } from '@/components/library/LibraryPaperCard';
import type { MistakeEntry } from '@/data/mistakes';
import { explainMistakePrompt } from '@/data/tutor-handoff';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useSettingsStore } from '@/store/settings';

/** One question in the bank (board "Mistakes"): its subject and topic, the question, what you said, and the right answer once opened. */
export function MistakeCard({ entry }: { entry: MistakeEntry }) {
  const [open, setOpen] = useState(false);
  const t = useT();
  const p = kp();
  const language = useSettingsStore((st) => st.language);
  const { mistake, origin, subject, question } = entry;

  return (
    <KCard
      onPress={() => {
        haptic.tap();
        setOpen((v) => !v);
      }}
      accessibilityState={{ expanded: open }}
      accessibilityLabel={`${subject.name}, ${origin.label}. ${question.prompt}`}
      style={{ gap: 10 }}
    >
      <Row gap={8}>
        <KPill tone={toneFor(subject.id)} label={subject.name} upper style={{ maxWidth: '55%' }} />
        <T k="tag" color={p.sub} numberOfLines={1} style={{ flex: 1 }}>
          {origin.label}
        </T>
        {mistake.wrongCount > 1 ? <KPill tone="rose" label={t('ms.missed', { n: mistake.wrongCount })} /> : null}
      </Row>

      <T w="800">{question.prompt}</T>

      <Row gap={8} top>
        <Ms name="cancel" size={18} color={p.roseInk} fill />
        <T k="sm" w="700" color={p.roseInk} style={{ flex: 1 }}>
          {t('ms.said', { a: question.options[mistake.lastPicked] ?? '–' })}
        </T>
      </Row>

      {open ? (
        <Col gap={10}>
          <Row gap={8} top>
            <Ms name="check_circle" size={18} color={p.mintInk} fill />
            <T k="sm" w="800" color={p.mintInk} style={{ flex: 1 }}>
              {t('ms.answer', { a: question.options[question.correct] })}
            </T>
          </Row>
          <T k="sm" color={p.sub} style={{ lineHeight: 19 }}>
            {question.explanation.map((seg) => seg.text).join('')}
          </T>
          <View>
            <Btn
              sm
              tone="violet"
              icon="smart_toy"
              label={t('mistakes.explain')}
              onPress={() => {
                haptic.tap();
                openTutorWith(explainMistakePrompt(question, mistake.lastPicked, language));
              }}
            />
          </View>
        </Col>
      ) : null}

      <Row gap={4}>
        <Ms name={open ? 'expand_less' : 'expand_more'} size={18} color={p.primary} />
        <T k="tag" color={p.primary}>
          {open ? t('ms.hide') : t('ms.show')}
        </T>
      </Row>
    </KCard>
  );
}
