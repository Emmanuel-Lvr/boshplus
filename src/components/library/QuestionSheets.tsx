import { Image } from 'expo-image';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { AcademicPath } from '@/academic/types';
import { images } from '@/assets';
import { Chips, QuietLink, RowCard, SoftRow } from '@/components/exam-centre/ExamParts';
import { Bar, Btn, Col, K, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftChip } from '@/components/kit/SoftParts';
import { DrawStroke, Moves } from '@/components/onboarding/introMotion';
import { MathText } from '@/components/smartscan/MathText';
import { scanPercent } from '@/components/smartscan/ScanParts';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { SwapIn } from '@/components/ui/motion';
import { useT, type StringKey, type Translate } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { plainMaths } from '@/lib/maths-text';
import { playEvent } from '@/lib/sounds';
import type { PaperQuestionList } from '@/library/usePaperQuestions';
import { ticked, type PaperWork, type WorkQuestion } from '@/library/work';
import { smartScanApi, SmartScanError, type AskMode } from '@/smartscan/api';
import { isDark } from '@/theme';
import type { Language } from '@/store/settings';

import { PaperSheet } from './PaperSheet';

/** The two sheets of the paper reader: the questions, ticked with a pen, and Ollie on one question torn out of the paper. */

const TICK = 'M4 17c3 2 5 5 7 9C15 15 20 8 27 3';

/** A pen tick, drawn when it is made and simply there afterwards. */
export function PenTick({ size = 38, fresh }: { size?: number; fresh?: boolean }) {
  const color = soft().doneInk;
  return (
    <Svg width={size} height={size} viewBox="0 0 30 30">
      {fresh ? <DrawStroke d={TICK} length={40} color={color} width={4} duration={400} /> : <Path d={TICK} fill="none" stroke={color} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />}
    </Svg>
  );
}

export const questionName = (q: Pick<WorkQuestion, 'number'>, t: Translate) => (q.number ? t('read.questionN', { n: q.number }) : t('read.question'));

const marksOf = (n: number | null, t: Translate) => (n === null ? null : n === 1 ? t('read.markOne') : t('read.marks', { n }));

/* ------------------------------------------------------------------------------------------------ no list yet */

/** Why there is no list of questions, and what can be done about it. */
function NoQuestions({ list, onKeepReading, onPremium }: { list: PaperQuestionList; onKeepReading: () => void; onPremium: () => void }) {
  const t = useT();
  const p = kp();
  const { scan, state } = list;
  if (state === 'loading')
    return (
      <View style={{ height: 220, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={K.violet} />
      </View>
    );
  const say = (image: number, title: string, body: string, end?: ReactNode) => (
    <Col gap={8} style={{ alignItems: 'center', paddingTop: 10 }} accessibilityLiveRegion="polite">
      <Image source={image} contentFit="contain" style={{ width: 118, height: 118 }} accessible={false} accessibilityIgnoresInvertColors />
      <T size={19} lh={25} w="900" center>
        {title}
      </T>
      <T lh={22} w="700" center color={p.sub}>
        {body}
      </T>
      <View style={{ alignSelf: 'stretch', marginTop: 10, gap: 4 }}>{end}</View>
    </Col>
  );
  if (state === 'reading' && scan.doc) {
    const pct = scanPercent(scan.doc);
    return say(
      images.reading,
      t('read.findingTitle'),
      t('read.findingBody'),
      <>
        <Bar thick tone="violet" value={pct} accessibilityLabel={`${pct}%`} />
        <T center w="900" lh={24}>{`${pct}%`}</T>
        <Btn tone="lilac" label={t('read.keepReading')} onPress={onKeepReading} />
      </>,
    );
  }
  if (state === 'problem') {
    const kind = scan.problem?.kind;
    if (kind === 'premium_required') return say(images.locked, t('read.premiumTitle'), t('read.premiumBody'), <Btn tone="gold" label={t('papers.seePremium')} onPress={onPremium} />);
    const [image, title, body]: [number, StringKey, StringKey] = kind === 'offline' ? [images.offline, 'read.offTitle', 'read.offBody'] : kind === 'quota' ? [images.oops, 'read.quotaTitle', 'read.quotaBody'] : [images.oops, 'read.wrongTitle', 'read.wrongBody'];
    return say(image, t(title), t(body), <Btn tone="violet" label={t('library.tryAgain')} onPress={scan.reload} />);
  }
  if (state === 'empty') return say(images.thinking, t('read.emptyTitle'), t(scan.doc?.held ? 'read.emptyHeld' : 'read.emptyBody'), <Btn tone="lilac" label={t('read.keepReading')} onPress={onKeepReading} />);
  const failed = state === 'failed';
  return say(
    failed ? images.oops : images.scan,
    t(failed ? 'read.failedTitle' : 'read.noneTitle'),
    t(failed ? 'read.failedBody' : 'read.noneBody'),
    <Btn tone="gold" label={t(scan.starting ? 'read.starting' : failed ? 'library.tryAgain' : 'read.find')} disabled={scan.starting} onPress={() => void scan.extract()} />,
  );
}

/* ------------------------------------------------------------------------------------------------ the tick list */

export function QuestionsSheet({ visible, list, work, onTick, onAsk, onPage, onFinish, onPremium, onClose }: { visible: boolean; list: PaperQuestionList; work: PaperWork; onTick: (key: string) => void; onAsk: (q: WorkQuestion) => void; onPage?: (page: number) => void; onFinish: () => void; onPremium: () => void; onClose: () => void }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const [fresh, setFresh] = useState<string[]>([]);
  const { questions } = list;
  const done = ticked({ ...work, questions });
  const some = list.state === 'ready';
  return (
    <PaperSheet
      visible={visible}
      title={t('read.questions')}
      sub={some ? t('read.tickNote') : undefined}
      right={
        some ? (
          <T size={17} lh={22} w="900" color={s.doneInk} accessibilityLiveRegion="polite">
            {t('shelf.nOf', { n: done, total: questions.length })}
          </T>
        ) : undefined
      }
      onClose={onClose}
    >
      {some ? (
        <>
          <View style={{ marginHorizontal: 16, marginTop: 12 }}>
            <Bar tone="mint" value={(done / questions.length) * 100} accessibilityLabel={t('read.nDone', { n: done, total: questions.length })} />
          </View>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14 }}>
            <RowCard style={{ paddingHorizontal: 12, paddingVertical: 0 }}>
              {questions.map((q, i) => {
                const on = work.ticks.includes(q.key);
                const name = questionName(q, t);
                return (
                  <Row key={q.key} gap={10} style={{ minHeight: 78, borderTopWidth: i ? 1.5 : 0, borderTopColor: s.line, paddingVertical: 8 }}>
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityLabel={t('read.tickA11y', { q: name })}
                      accessibilityState={{ checked: on }}
                      onPress={() => {
                        haptic.select();
                        if (!on) playEvent('task.check');
                        setFresh((f) => (on ? f.filter((k) => k !== q.key) : [...f, q.key]));
                        onTick(q.key);
                      }}
                      style={{ width: 46, height: 46, borderRadius: 12, borderWidth: 2.5, borderColor: '#b9a6f2', backgroundColor: isDark() ? s.track : '#ffffff' }}
                    >
                      {on ? (
                        <View style={{ position: 'absolute', left: 4, top: -3 }}>
                          <PenTick fresh={fresh.includes(q.key)} />
                        </View>
                      ) : null}
                    </Pressable>
                    <Pressable accessibilityRole={onPage && q.page ? 'link' : 'text'} disabled={!onPage || !q.page} onPress={() => q.page && onPage?.(q.page)} style={{ flex: 1, minWidth: 0 }}>
                      <T lh={20} w="700" numberOfLines={2}>
                        {q.number ? <T lh={20} w="900">{`${q.number}. `}</T> : null}
                        {plainMaths(q.text).replace(/\s*\n\s*/g, ' ')}
                      </T>
                      <T size={14} lh={19} w="700" color={p.sub}>
                        {[marksOf(q.marks, t), q.page ? t('read.onPage', { n: q.page }) : null].filter(Boolean).join(', ')}
                      </T>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('read.askA11y', { q: name })}
                      onPress={() => {
                        haptic.tap();
                        onAsk(q);
                      }}
                      style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: s.track, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Image source={images.tutorAvatar} contentFit="cover" style={{ width: 36, height: 36, borderRadius: 18 }} accessible={false} accessibilityIgnoresInvertColors />
                    </Pressable>
                  </Row>
                );
              })}
            </RowCard>
            {questions[0]?.scanId ? (
              <T size={14} lh={20} w="700" color={p.sub} style={{ marginTop: 12 }}>
                {`${t('read.fromScan')}${list.scan.doc?.held || list.scan.doc?.pagesFailed.length ? ` ${t('read.gaps')}` : ''}`}
              </T>
            ) : null}
          </ScrollView>
          <View style={{ paddingHorizontal: 16, paddingTop: 4 }}>
            <Btn tone="gold" label={t('read.finish')} onPress={onFinish} />
          </View>
        </>
      ) : (
        <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 10 }}>
          <NoQuestions list={list} onKeepReading={onClose} onPremium={onPremium} />
          {list.state === 'loading' ? null : <QuietLink label={t('read.finish')} onPress={onFinish} />}
        </ScrollView>
      )}
    </PaperSheet>
  );
}

/* ------------------------------------------------------------------------------------------------ Ollie on one question */

type Help = 'hint' | 'explain' | 'breakdown' | 'solve';
const HELP: { mode: Help; art: ArtName; title: StringKey; sub: StringKey }[] = [
  { mode: 'hint', art: 'ui-hint', title: 'read.hint', sub: 'read.hintSub' },
  { mode: 'explain', art: 'icon-explain', title: 'read.explain', sub: 'read.explainSub' },
  { mode: 'breakdown', art: 'ask-breakdown', title: 'read.breakdown', sub: 'read.breakdownSub' },
  { mode: 'solve', art: 'ask-solve', title: 'read.solve', sub: 'read.solveSub' },
];
const HINTS = 3;

/** The question as a strip torn from the paper. */
function TornQuestion({ text, math }: { text: string; math: boolean }) {
  return (
    <Moves frames={{ y: [180, -8, 0], opacity: [0, 1, 1] }} at={[0, 0.75, 1]} duration={560} style={{ marginHorizontal: 24, marginBottom: 14 }}>
      <View style={{ transform: [{ rotate: '-1.5deg' }] }}>
        <View style={{ backgroundColor: '#ffffff', borderTopLeftRadius: 3, borderTopRightRadius: 3, maxHeight: 190 }}>
          <ScrollView contentContainerStyle={{ paddingTop: 14, paddingBottom: 6, paddingLeft: 26, paddingRight: 16 }}>
            <MathText text={math ? text : plainMaths(text)} math={math} variant="body-md" color="#191930" plainFirst />
          </ScrollView>
        </View>
        <Svg width="100%" height={11} viewBox="0 0 250 11" preserveAspectRatio="none">
          <Path d={`M0 0H250V4${Array.from({ length: 25 }, (_, i) => `L${245 - i * 10} ${i % 2 ? 4 : 11}`).join('')}L0 4Z`} fill="#ffffff" />
        </Svg>
      </View>
    </Moves>
  );
}

type Said = { kind: 'menu' } | { kind: 'busy' | 'said' | 'error'; mode: Help; step: number; text: string };

export function AskSheet({
  visible,
  path,
  list,
  question,
  language,
  onPick,
  onTutor,
  onSee,
  onPremium,
  onClose,
}: {
  visible: boolean;
  path: AcademicPath;
  list: PaperQuestionList;
  question: WorkQuestion | null;
  language: Language;
  onPick: (q: WorkQuestion) => void;
  /** A typed question is not one SmartScan knows: Ollie gets its words in the tutor instead. */
  onTutor: (mode: Help, text: string) => void;
  onSee: (screen: 'similar' | 'related' | 'question', scanId: number) => void;
  onPremium: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const p = kp();
  const s = soft();
  const [said, setSaid] = useState<Said>({ kind: 'menu' });
  // An answer that arrives after the student has moved on is dropped.
  const turn = useRef(0);
  const key = question?.key;
  const [shown, setShown] = useState({ key, visible });
  if (shown.key !== key || shown.visible !== visible) {
    setShown({ key, visible });
    setSaid({ kind: 'menu' });
  }
  useEffect(() => {
    turn.current += 1;
  }, [key, visible]);

  if (!question)
    return (
      <PaperSheet visible={visible} title={t('read.ollie')} onClose={onClose}>
        <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 10 }}>
          <NoQuestions list={list} onKeepReading={onClose} onPremium={onPremium} />
        </ScrollView>
      </PaperSheet>
    );

  const { text, math } = list.full(question);
  const ask = async (mode: Help, step = 1) => {
    if (!question.scanId) return onTutor(mode, text);
    const mine = ++turn.current;
    setSaid({ kind: 'busy', mode, step, text: '' });
    try {
      const reply = await smartScanApi.ask(path, question.scanId, { mode: mode as AskMode, ...(mode === 'hint' ? { step } : {}), language });
      if (turn.current === mine) setSaid({ kind: 'said', mode, step, text: reply });
    } catch (e) {
      const code = e instanceof SmartScanError ? e.code : '';
      const why: StringKey = code === 'offline' ? 'read.errOffline' : code === 'quota' || code === 'rate_limited' ? 'read.errQuota' : code === 'premium_required' ? 'read.errPremium' : 'read.errOther';
      if (turn.current === mine) setSaid({ kind: 'error', mode, step, text: t(why) });
    }
  };
  const helpName = said.kind === 'menu' ? t('read.need') : t(HELP.find((h) => h.mode === said.mode)!.title);
  const sub = said.kind !== 'menu' && said.mode === 'hint' ? t('read.hintN', { n: said.step, total: HINTS }) : helpName;

  return (
    <PaperSheet visible={visible} title={questionName(question, t)} sub={sub} maxHeight="70%" above={<TornQuestion key={question.key} text={text} math={math} />} onClose={onClose}>
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8, gap: 16 }}>
        {said.kind === 'menu' ? (
          <>
            {list.questions.length > 1 ? (
              <Chips>
                {list.questions.map((q, i) => (
                  <SoftChip key={q.key} label={q.number ?? `${i + 1}`} on={q.key === question.key} onPress={() => onPick(q)} />
                ))}
              </Chips>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {HELP.map((h) => (
                <Pressable
                  key={h.mode}
                  accessibilityRole="button"
                  accessibilityLabel={`${t(h.title)}. ${t(h.sub)}`}
                  onPress={() => {
                    haptic.tap();
                    void ask(h.mode);
                  }}
                  style={{ flexBasis: '45%', flexGrow: 1, marginBottom: 4 }}
                >
                  {({ pressed }) => (
                    <View style={[{ flexGrow: 1, minHeight: 92, borderRadius: 18, padding: 12, justifyContent: 'center', gap: 4, backgroundColor: p.card }, pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 4px 0 0 ${s.lip}` }]}>
                      <Row gap={8}>
                        <ArtIcon name={h.art} size={32} />
                        <T size={16} lh={21} w="900" style={{ flex: 1 }}>
                          {t(h.title)}
                        </T>
                      </Row>
                      <T size={14} lh={19} w="700" color={p.sub}>
                        {t(h.sub)}
                      </T>
                    </View>
                  )}
                </Pressable>
              ))}
            </View>
            {question.scanId ? (
              <RowCard>
                <SoftRow first pic={<ArtIcon name="ask-practise" size={34} />} title={t('read.similar')} onPress={() => onSee('similar', question.scanId!)} />
                <SoftRow pic={<ArtIcon name="ask-related" size={34} />} title={t('read.related')} onPress={() => onSee('related', question.scanId!)} />
                <SoftRow pic={<ArtIcon name="ui-official" size={34} />} title={t('read.inFull')} onPress={() => onSee('question', question.scanId!)} />
              </RowCard>
            ) : null}
          </>
        ) : (
          <SwapIn>
            <Col gap={16}>
              <Row gap={10} style={{ alignItems: 'flex-end' }}>
                <Moves frames={{ rotate: [0, 3, -2, 0], y: [0, -3, 0, 0] }} duration={900} loop={said.kind === 'busy'} ease="inOut" origin="bottom">
                  <Image source={said.kind === 'error' ? images.oops : images.tutor} contentFit="contain" style={{ width: 84, height: 112 }} accessible={false} accessibilityIgnoresInvertColors />
                </Moves>
                <View accessibilityLiveRegion="polite" style={{ flex: 1, minWidth: 0, minHeight: 96, justifyContent: 'center', borderRadius: 20, borderBottomLeftRadius: 4, padding: 14, backgroundColor: p.card, marginBottom: 4, boxShadow: `0 4px 0 0 ${s.lip}` }}>
                  {said.kind === 'busy' ? (
                    <Dots label={t('read.thinking')} />
                  ) : said.kind === 'error' ? (
                    <T size={16} lh={23} w="700">
                      {said.text}
                    </T>
                  ) : (
                    <MathText text={said.text} math={said.text.includes('$')} variant="body-lg" color={p.text} />
                  )}
                </View>
              </Row>
              {said.kind === 'busy' ? null : (
                <Col gap={12}>
                  <Row gap={10}>
                    {said.kind === 'error' ? (
                      <Btn flex tone="lilac" label={t('library.tryAgain')} onPress={() => void ask(said.mode, said.step)} />
                    ) : said.mode === 'hint' && said.step < HINTS ? (
                      <Btn flex tone="lilac" label={t('read.anotherHint')} onPress={() => void ask('hint', said.step + 1)} />
                    ) : (
                      <Btn flex tone="lilac" label={t('read.otherHelp')} onPress={() => setSaid({ kind: 'menu' })} />
                    )}
                    {said.mode !== 'solve' ? <Btn flex tone="lilac" label={t('read.solve')} onPress={() => void ask('solve')} /> : null}
                  </Row>
                  <Btn tone="gold" label={t('read.canDo')} onPress={onClose} />
                </Col>
              )}
            </Col>
          </SwapIn>
        )}
        <T size={14} lh={19} w="700" center color={p.sub}>
          {t('read.careful')}
        </T>
      </ScrollView>
    </PaperSheet>
  );
}

/** Three dots hopping while Ollie thinks. */
function Dots({ label }: { label: string }) {
  return (
    <Row gap={7} accessible accessibilityLabel={label}>
      {[0, 1, 2].map((i) => (
        <Moves key={i} frames={{ y: [0, 0, -8, 0, 0] }} at={[0, 0.05 + i * 0.15, 0.25 + i * 0.15, 0.45 + i * 0.15, 1]} duration={900} loop ease="linear">
          <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: K.violet }} />
        </Moves>
      ))}
    </Row>
  );
}
