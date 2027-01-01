import { Image } from 'expo-image';
import { Redirect, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg from 'react-native-svg';

import { pathInfo } from '@/academic';
import { images } from '@/assets';
import { QuietLink, RowCard, SoftFoot, SoftRow, Tag, softPage } from '@/components/exam-centre/ExamParts';
import { Bar, Btn, Col, Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn, SoftCard, TopRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { PaperEnvelopeMoment } from '@/components/moments/PaperEnvelope';
import { DrawStroke, Moves } from '@/components/onboarding/introMotion';
import { PaperShareCard, paperVerdict } from '@/components/share/ShareCard';
import { ShareCardButton } from '@/components/share/ShareCardButton';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { PopIn, Reveal } from '@/components/ui/motion';
import { getPaper, getPaperSubject } from '@/data/past-questions';
import { missedOf, topicsOf, toFixNow } from '@/data/paper-fixes';
import { resultSound } from '@/data/quiz-progress';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { clock } from '@/library/work';
import { useAcademicPath } from '@/store/academic';
import { usePapersStore } from '@/store/papers';
import { useUserStore } from '@/store/user';
import { isDark } from '@/theme';

/**
 * The result of one of Ollie's practice papers, as a marked sheet (canvas "BoshPlus Past Papers redesign"): the score ringed
 * in red, one kind line, right / wrong / empty and the time, then the topics where the paper names them. Its button goes
 * straight to the questions missed.
 */

/** A score at or above this is a good one; below OOPS_PCT the words stay gentle. */
const TROPHY_PCT = 80;
const OOPS_PCT = 50;
const RING = 'M30 20C62 2 120 4 138 30c14 24-14 50-62 54C34 87 6 70 8 46 10 26 36 10 84 9';

export default function PaperResultsScreen() {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const s = soft();
  const last = usePapersStore((x) => x.last);
  const reward = useUserStore((x) => x.lastReward);
  const leveledUp = reward?.source === 'paper' && reward.toLevel > reward.fromLevel ? reward.toLevel : null;
  const path = useAcademicPath();
  // A result left over from another academic path is not shown.
  const paper = getPaper(path, last?.paperId);
  const finished = !!last && !!paper;
  // The envelope (canvas "BoshPlus app animations", board 4) plays once as the results arrive; the sheet slides in after it.
  const [envelope, setEnvelope] = useState(true);
  const [open, setOpen] = useState(false);
  const correct = last?.correct ?? 0;
  const total = last?.total ?? 0;
  const pct = total ? Math.round((correct / total) * 100) : 0;
  useEffect(() => {
    if (!finished) return;
    if (pct >= TROPHY_PCT) haptic.success();
    else haptic.tap();
    // A level-up is its own moment; otherwise the sound says how it went: all right, a pass, or a kind "try again".
    if (leveledUp) playSound('levelUp');
    else playSound(resultSound(correct, total));
  }, [finished, pct, leveledUp, correct, total]);
  const missed = useMemo(() => (last && paper ? missedOf(paper.questions, last.answers) : []), [last, paper]);
  const topics = useMemo(() => (last && paper ? topicsOf(paper.questions, last.answers) : []), [last, paper]);

  if (!last || !paper) return <Redirect href="/past-questions" />;

  const subject = getPaperSubject(paper);
  const paperLine = `${subject.name} · ${pathInfo(paper.academicPath).short} · ${paper.label}`;
  const blank = missed.filter((m) => m.picked === undefined).length;
  const wrong = missed.length - blank;
  const weakest = topics.filter((x) => x.right < x.total).sort((a, b) => a.right / a.total - b.right / b.total)[0]?.topic;
  const verdict = !missed.length ? t('result.perfect') : pct >= OOPS_PCT ? (weakest ? t('result.goodTopic', { topic: weakest }) : t('result.good')) : t('result.low');
  const fixes = toFixNow(missed.length, pct);
  const leave = () => router.replace('/past-questions');
  const red = isDark() ? p.roseInk : '#c2183f';
  const play = !envelope;

  return (
    <>
      <Screen
        tabBar={false}
        bottomPad={24}
        {...softPage()}
        footer={
          <SoftFoot style={{ gap: 2 }}>
            {fixes ? <Btn tone="gold" label={fixes === 1 ? t('result.fixOne') : fixes < missed.length ? t('result.fixFirst', { n: fixes }) : t('result.fix', { n: fixes })} onPress={() => router.push('/paper-fix')} /> : <Btn tone="gold" label={t('pr.backPapers')} onPress={leave} />}
            <QuietLink label={t('result.again')} onPress={() => router.replace({ pathname: '/quiz', params: { paper: paper.id } })} />
          </SoftFoot>
        }
      >
        <TopRow>
          <RoundBtn icon="close" label={t('pr.close')} onPress={leave} />
          <T k="h3" size={20} lh={26} w="900" center accessibilityRole="header" style={{ flex: 1 }}>
            {t('result.title')}
          </T>
          <ShareCardButton
            label={t('share.result')}
            trigger={(show) => <RoundBtn icon="ios_share" label={t('share.result')} onPress={show} />}
            card={<PaperShareCard paper={paperLine} correct={last.correct} total={last.total} />}
            cardLabel={t('share.paper.a11y', { paper: paperLine, score: `${last.correct}/${last.total}`, verdict: t(`share.paper.${paperVerdict(pct)}`) })}
          />
        </TopRow>
        <View style={{ paddingHorizontal: 16, gap: 16 }}>
          {/* Drawn again once the envelope has gone, so its arrival is seen. */}
          <Moves key={String(play)} frames={{ y: [620, 0], rotate: [5, 0] }} duration={600}>
            <SoftCard
              big
              head={
                <View style={{ paddingVertical: 10, paddingHorizontal: 18 }}>
                  <T size={17} lh={22} w="900" color="#ffffff">
                    {subject.name}
                  </T>
                  <T size={14} lh={20} w="700" color="#ffffff">
                    {t('result.ollies', { paper: paper.label, n: last.total })}
                  </T>
                </View>
              }
            >
              <Row between style={{ paddingLeft: 16, paddingRight: 12, paddingTop: 12 }}>
                <View accessible accessibilityLabel={t('exams.marksOf', { n: last.correct, total: last.total })} style={{ width: 156, height: 96, alignItems: 'center', justifyContent: 'center' }}>
                  <Svg width={156} height={95} viewBox="0 0 148 90" style={{ position: 'absolute', left: 0, top: 0 }}>
                    <DrawStroke d={RING} length={440} color="#e11d48" width={4} delay={600} duration={700} />
                  </Svg>
                  <Row style={{ transform: [{ rotate: '-4deg' }], alignItems: 'flex-end' }}>
                    <T size={38} lh={46} w="900" color={red} maxFontSizeMultiplier={1}>
                      {last.correct}
                    </T>
                    <T size={24} lh={38} w="900" color={red} maxFontSizeMultiplier={1}>
                      {`/${last.total}`}
                    </T>
                  </Row>
                </View>
                <PopIn delay={1200}>
                  <Image source={!missed.length ? images.trophy : pct >= OOPS_PCT ? images.celebrate : images.keepGoing} contentFit="contain" style={{ width: 92, height: 120 }} accessible={false} accessibilityIgnoresInvertColors />
                </PopIn>
              </Row>
              <Col gap={10} style={{ paddingHorizontal: 18, paddingBottom: 14 }}>
                <T size={17} lh={23} w="900">
                  {verdict}
                </T>
                <Row gap={8} wrap>
                  <Tag tone="gold" art="ui-xp" label={t('pr.xp', { xp: last.correct * 10 })} />
                  {leveledUp ? <Tag tone="mint" art="ui-star" label={t('pr.levelUnlocked', { n: leveledUp })} /> : null}
                </Row>
              </Col>
              {/* iOS only draws dashes on a whole box, so the box is cut down to its top edge. */}
              <View style={{ height: 2, overflow: 'hidden', marginHorizontal: 14 }}>
                <View style={{ height: 10, marginHorizontal: -4, borderWidth: 2, borderStyle: 'dashed', borderColor: s.lip }} />
              </View>
              <View style={{ flexDirection: 'row', paddingTop: 14, paddingBottom: topics.length ? 6 : 14, paddingHorizontal: 10 }}>
                <Fact art="ui-done" n={String(last.correct)} label={t('result.right')} />
                <Fact art="ui-wrong" n={String(wrong)} label={t('result.wrong')} />
                <Fact art="ui-blank" n={String(blank)} label={t('result.empty')} />
                <Fact art="ui-clock" n={clock(last.seconds)} label={t('result.minutes')} />
              </View>
              {topics.length ? (
                <View style={{ paddingHorizontal: 18, paddingBottom: 14, paddingTop: 6 }}>
                  {topics.map((x) => {
                    const share = x.right / x.total;
                    return (
                      <Row key={x.topic} accessible accessibilityLabel={t('result.topicA11y', { topic: x.topic, n: x.right, total: x.total })} gap={10} style={{ minHeight: 36, paddingVertical: 4 }}>
                        <T lh={20} w="800" style={{ width: '38%' }}>
                          {x.topic}
                        </T>
                        <View style={{ flex: 1 }}>
                          <Bar value={share * 100} color={share > 0.7 ? '#22a35a' : share >= 0.4 ? '#e0901a' : '#e11d48'} track={s.track} />
                        </View>
                        <T lh={20} w="900" style={{ minWidth: 46, textAlign: 'right' }}>{`${x.right} / ${x.total}`}</T>
                      </Row>
                    );
                  })}
                </View>
              ) : null}
            </SoftCard>
          </Moves>

          <RowCard>
            <SoftRow
              first
              pic={<ArtIcon name="mistakes" size={42} />}
              title={t(open ? 'result.hide' : 'result.see')}
              sub={t('result.seeBody', { n: last.total })}
              end={
                <View pointerEvents="none">
                  <Ms name={open ? 'expand_less' : 'expand_more'} size={26} color={s.ink} />
                </View>
              }
              onPress={() => setOpen((x) => !x)}
            />
          </RowCard>
          {open
            ? paper.questions.map((q, i) => {
                const picked = last.answers[i];
                const right = picked === q.correct;
                return (
                  <Reveal key={q.id} index={i}>
                    <SoftCard style={{ gap: 8 }}>
                      <Row gap={10} top>
                        <ArtIcon name={right ? 'ui-done' : q.options[picked] === undefined ? 'ui-blank' : 'ui-wrong'} size={26} />
                        <T size={16} lh={23} w="800" style={{ flex: 1 }}>
                          {`${i + 1}. ${q.prompt}`}
                        </T>
                      </Row>
                      {right ? null : (
                        <T lh={21} w="700" color={p.roseInk}>
                          {q.options[picked] === undefined ? t('result.noAnswer') : t('ms.said', { a: q.options[picked] })}
                        </T>
                      )}
                      <T lh={21} w="800" color={p.mintInk}>
                        {t('ms.answer', { a: q.options[q.correct] })}
                      </T>
                      <T lh={21} w="600" color={p.sub}>
                        {q.explanation.map((x) => x.text).join('')}
                      </T>
                    </SoftCard>
                  </Reveal>
                );
              })
            : null}
        </View>
      </Screen>
      {envelope ? (
        <PaperEnvelopeMoment
          paper={`${subject.name} · ${paper.label}`}
          pct={pct}
          correct={last.correct}
          total={last.total}
          verdict={verdict}
          strong={pct >= TROPHY_PCT}
          tone={pct >= TROPHY_PCT ? 'good' : pct >= OOPS_PCT ? 'fair' : 'low'}
          onDone={() => setEnvelope(false)}
        />
      ) : null}
    </>
  );
}

function Fact({ art, n, label }: { art: ArtName; n: string; label: string }) {
  return (
    <View accessible accessibilityLabel={`${n} ${label}`} style={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
      <ArtIcon name={art} size={26} />
      <T size={19} lh={24} w="900" maxFontSizeMultiplier={1.2} style={{ marginTop: 3, fontVariant: ['tabular-nums'] }}>
        {n}
      </T>
      <T size={14} lh={18} w="700" color={kp().sub} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {label}
      </T>
    </View>
  );
}
