import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { AskOllie, Chips, QuietLink, SoftFoot, SoftState, softPage } from '@/components/exam-centre/ExamParts';
import { ReportSheet, type ReportTarget } from '@/components/exam-centre/ReportSheet';
import { AnswerBox, answersWide } from '@/components/game/AnswerBox';
import { answerInk } from '@/components/game/AnswerSheet';
import { Btn, Col, Ms, Rise, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Eyebrow, Rich, SoftCard, SoftChip, TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { getPaper, type PastPaper } from '@/data/past-questions';
import { explainMistakePrompt } from '@/data/tutor-handoff';
import { usePaperMistakes } from '@/exam-centre/usePaperMistakes';
import { useExams } from '@/exams/store';
import type { ExamResult } from '@/exams/types';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useAcademicProfile } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';

/**
 * Going through a marked exam: the questions to fix first, then the right ones or all of them. A question opens to the
 * student's answer beside the right one, the working, the tutor, and a way to report it.
 */

type Marked = ExamResult['answers'][number];
type Filter = 'fix' | 'right' | 'all';

export default function ExamAnswersScreen() {
  const t = useT();
  const router = useRouter();
  const { attempt: clientId } = useLocalSearchParams<{ attempt?: string }>();
  const path = useAcademicProfile().path;
  const attempt = useExams((s) => (clientId ? s.attempts[clientId] : undefined));
  const paper = getPaper(path, attempt?.paperRef);
  const result = attempt?.result ?? null;
  const missed = result?.answers.filter((m) => !m.right) ?? [];
  const [filter, setFilter] = useState<Filter>(missed.length ? 'fix' : 'all');
  // The first one to fix starts open, so the student sees what a question holds.
  const [open, setOpen] = useState<number | null>(missed[0]?.idx ?? null);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const toFix = usePaperMistakes(paper, result);
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/past-questions'));

  if (!attempt || !paper || !result) {
    return (
      <Screen tabBar={false} background={soft().page}>
        <TitleRow title={t('xn.myAnswers')} onBack={back} />
        <View style={{ paddingHorizontal: 16 }}>
          <SoftState image={images.paperProblem} title={t('exams.resultGone')}>
            <Btn tone="violet" label={t('exams.backToExams')} onPress={() => router.navigate('/past-questions')} />
          </SoftState>
        </View>
      </Screen>
    );
  }

  const shown = result.answers.filter((m) => paper.questions[m.idx] && (filter === 'all' || (filter === 'right') === m.right));
  const pick = (f: Filter) => {
    setFilter(f);
    setOpen(null);
  };

  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      {...softPage()}
      footer={
        toFix.count > 0 ? (
          <SoftFoot>
            <Btn tone="gold" label={toFix.count === 1 ? t('xn.fixOne') : t('xr.fixThese', { n: toFix.count })} trailingIcon="arrow_forward" onPress={() => router.push(toFix.href)} />
          </SoftFoot>
        ) : undefined
      }
    >
      <TitleRow title={t('xn.myAnswers')} onBack={back} />
      <View style={{ paddingHorizontal: 16, paddingTop: 4, gap: 14 }}>
        <Chips>
          {missed.length ? <SoftChip label={t('ms.toFix', { n: missed.length })} on={filter === 'fix'} onPress={() => pick('fix')} /> : null}
          {result.right ? <SoftChip label={t('xn.nRight', { n: result.right })} on={filter === 'right'} onPress={() => pick('right')} /> : null}
          <SoftChip label={t('xn.allN', { n: result.answers.length })} on={filter === 'all'} onPress={() => pick('all')} />
        </Chips>
        {shown.map((m, i) => (
          <Rise key={`${filter}-${m.idx}`} delay={Math.min(i, 5) * 50}>
            <AnswerCard
              paper={paper}
              marked={m}
              open={open === m.idx}
              onToggle={() => setOpen((v) => (v === m.idx ? null : m.idx))}
              onReport={() => setReport({ source: 'ai', ref: `${paper.id}#${paper.questions[m.idx].id}`.slice(0, 200), title: `${paper.subject} · ${paper.label} · ${t('exams.questionN', { n: m.idx + 1 })}`, what: 'question' })}
            />
          </Rise>
        ))}
      </View>
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </Screen>
  );
}

function AnswerCard({ paper, marked, open, onToggle, onReport }: { paper: PastPaper; marked: Marked; open: boolean; onToggle: () => void; onReport: () => void }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const language = useSettingsStore((st) => st.language);
  const q = paper.questions[marked.idx];
  const empty = marked.choice === null;
  const said = marked.choice === null ? null : (q.options[marked.choice] ?? '–');
  const answer = q.options[marked.correct] ?? '';
  const line = said === null ? t('xn.leftEmpty') : t('ms.said', { a: said });
  const lineInk = empty ? p.sub : answerInk(marked.right).ink;
  const wide = answersWide(said ?? '', answer);
  const word = marked.right ? t('exams.right') : empty ? t('xn.empty') : t('exams.wrong');

  return (
    <SoftCard style={{ padding: 0 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${t('exams.questionN', { n: marked.idx + 1 })}, ${word}. ${q.prompt}${open ? '' : `. ${line}`}`}
        accessibilityHint={t(open ? 'ms.hide' : 'ms.show')}
        onPress={() => {
          haptic.tap();
          onToggle();
        }}
      >
        {({ pressed }) => (
          <View style={{ padding: 14, paddingBottom: open ? 0 : 14, gap: 8, opacity: pressed ? 0.75 : 1 }}>
            <Row gap={8}>
              <ArtIcon name={marked.right ? 'ui-done' : empty ? 'ui-blank' : 'ui-wrong'} size={24} />
              <T size={13} lh={17} w="900" color={s.ink} style={{ flex: 1 }} numberOfLines={1}>
                {t('exams.questionN', { n: marked.idx + 1 })}
                {q.topic ? (
                  <T size={13} lh={17} w="700" color={p.sub}>
                    {`  ${q.topic}`}
                  </T>
                ) : null}
              </T>
            </Row>
            <Row gap={8} style={{ alignItems: 'flex-end' }}>
              <Col gap={5} f1>
                <Rich text={q.prompt} w="900" size={17} lh={24} />
                {open ? null : <Rich text={line} size={14} lh={19} w="800" color={lineInk} />}
              </Col>
              <Ms name={open ? 'expand_less' : 'expand_more'} size={24} color={s.ink} />
            </Row>
          </View>
        )}
      </Pressable>

      {open ? (
        <Col gap={12} style={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: 4 }}>
          <View style={{ flexDirection: wide || marked.right ? 'column' : 'row', gap: 8 }}>
            {marked.right ? null : <AnswerBox kind={empty ? 'empty' : 'wrong'} label={empty ? t('xn.leftEmpty') : t('ms.youSaid')} text={said} wide={wide} />}
            <AnswerBox kind="right" label={marked.right ? t('xn.youGotIt') : t('ms.right')} text={answer} wide={wide || marked.right} />
          </View>
          <Col gap={4} style={{ marginHorizontal: 2 }}>
            <Eyebrow>{t('xn.working')}</Eyebrow>
            <Rich text={q.explanation.map((x) => x.text).join('')} lh={23} w="600" />
          </Col>
          <Col>
            <AskOllie onPress={() => openTutorWith(explainMistakePrompt({ ...q, xp: 0 }, marked.choice ?? undefined, language))} />
            <QuietLink label={t('paperReport.title')} onPress={onReport} />
          </Col>
        </Col>
      ) : null}
    </SoftCard>
  );
}
