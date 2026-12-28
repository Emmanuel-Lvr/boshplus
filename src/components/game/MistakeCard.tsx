import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { subjectArt } from '@/academic/subject-art';
import { images } from '@/assets';
import { Col, KPill, Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Rich, SoftCard } from '@/components/kit/SoftParts';
import { ArtIcon } from '@/components/ui/ArtIcon';
import type { MistakeEntry } from '@/data/mistakes';
import { explainMistakePrompt } from '@/data/tutor-handoff';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useSettingsStore } from '@/store/settings';

import { answerInk } from './AnswerSheet';

/** Answers up to this long stand side by side; longer ones go one under the other. */
const SHORT = 14;

function AnswerBox({ right, label, text, wide }: { right: boolean; label: string; text: string; wide: boolean }) {
  const { ink, bg } = answerInk(right);
  return (
    <View style={{ flex: wide ? undefined : 1, minWidth: 0, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: bg, gap: 2 }}>
      <Row gap={5}>
        <ArtIcon name={right ? 'ui-done' : 'ui-wrong'} size={18} />
        <T k="lbl" size={13} lh={18} w="800" color={ink} style={{ flex: 1 }}>
          {label}
        </T>
      </Row>
      <Rich text={text} w="800" size={wide ? 16 : 20} lh={wide ? 22 : 27} color={ink} />
    </View>
  );
}

/** One question in the pile (canvas "BoshPlus Mistakes + Revision redesign"): tap it to see your answer beside the right one, and why. */
export function MistakeCard({ entry }: { entry: MistakeEntry }) {
  const [open, setOpen] = useState(false);
  const t = useT();
  const p = kp();
  const s = soft();
  const language = useSettingsStore((st) => st.language);
  const { mistake, origin, subject, question } = entry;
  const said = question.options[mistake.lastPicked] ?? '–';
  const answer = question.options[question.correct];
  const wide = said.length > SHORT || answer.length > SHORT;
  const art = subjectArt(subject.id);

  return (
    <SoftCard style={{ padding: 0 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${subject.name}, ${origin.label}. ${question.prompt}${open ? '' : `. ${t('ms.said', { a: said })}`}`}
        accessibilityHint={t(open ? 'ms.hide' : 'ms.show')}
        onPress={() => {
          haptic.tap();
          setOpen((v) => !v);
        }}
      >
        {({ pressed }) => (
          <View style={{ padding: 14, paddingBottom: open ? 0 : 14, gap: 10, opacity: pressed ? 0.75 : 1 }}>
            <Row gap={10}>
              {art ? <Image source={art} contentFit="contain" style={{ width: 36, height: 36 }} accessible={false} /> : <ArtIcon name="mistakes" size={36} />}
              <Col f1>
                <T k="sm" size={13} lh={17} w="900" color={s.ink} numberOfLines={1}>
                  {subject.name}
                </T>
                <T k="sm" size={13} lh={17} w="700" color={p.sub} numberOfLines={1}>
                  {origin.label}
                </T>
              </Col>
              {mistake.wrongCount > 1 ? <KPill tone="rose" label={t('ms.missed', { n: mistake.wrongCount })} /> : null}
            </Row>
            <Row gap={8} style={{ alignItems: 'flex-end' }}>
              <Col gap={8} f1>
                <Rich text={question.prompt} w="900" size={17} lh={23} />
                {open ? null : (
                  <Row gap={7} top>
                    <ArtIcon name="ui-wrong" size={20} />
                    <Rich text={t('ms.said', { a: said })} k="sm" size={14} lh={20} w="700" color={answerInk(false).ink} style={{ flex: 1 }} />
                  </Row>
                )}
              </Col>
              <Ms name={open ? 'expand_less' : 'expand_more'} size={24} color={s.ink} />
            </Row>
          </View>
        )}
      </Pressable>

      {open ? (
        <Col gap={12} style={{ padding: 14, paddingTop: 12 }}>
          <View style={{ flexDirection: wide ? 'column' : 'row', gap: 8 }}>
            <AnswerBox right={false} label={t('ms.youSaid')} text={said} wide={wide} />
            <AnswerBox right label={t('ms.right')} text={answer} wide={wide} />
          </View>
          <Rich text={question.explanation.map((seg) => seg.text).join('')} lh={22} w="600" style={{ marginHorizontal: 2 }} />
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              haptic.tap();
              openTutorWith(explainMistakePrompt(question, mistake.lastPicked, language));
            }}
          >
            {({ pressed }) => (
              <View style={{ minHeight: 46, borderRadius: 14, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: s.wash, opacity: pressed ? 0.75 : 1 }}>
                <Image source={images.tutorAvatar} contentFit="cover" style={{ width: 28, height: 28, borderRadius: 14 }} accessible={false} accessibilityIgnoresInvertColors />
                <T w="900" lh={20} color={s.ink}>
                  {t('mistakes.explain')}
                </T>
              </View>
            )}
          </Pressable>
        </Col>
      ) : null}
    </SoftCard>
  );
}
