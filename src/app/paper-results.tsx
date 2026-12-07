import { Image } from 'expo-image';
import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { pathInfo } from '@/academic';
import { images } from '@/assets';
import { Btn, Col, Confetti, Hdr, Hero, K, KCard, KPill, LinkBtn, Ms, Ring, Rise, Row, T, kp } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { PaperEnvelopeMoment } from '@/components/moments/PaperEnvelope';
import { PaperShareCard, paperVerdict } from '@/components/share/ShareCard';
import { ShareCardButton } from '@/components/share/ShareCardButton';
import { GameIcon, gamePicture } from '@/components/ui/GameIcon';
import { PopIn } from '@/components/ui/motion';
import { resultSound } from '@/data/quiz-progress';
import { getPaper, getPaperSubject } from '@/data/past-questions';
import { paperReviewPrompt } from '@/data/tutor-handoff';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useAcademicPath } from '@/store/academic';
import { usePapersStore } from '@/store/papers';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';
import { ArtIcon } from '@/components/ui/ArtIcon';

/** A score at or above this earns the trophy pose. */
const TROPHY_PCT = 80;
/** A score below this gets the gentle "oops" pose, never a harsh one. */
const OOPS_PCT = 50;

const mmss = (t: number) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;

/** Encouraging, never shaming (design principle: low pressure). */
function verdict(pct: number) {
  if (pct >= 80) return { title: 'pr.excellent', note: 'pr.excellentNote' } as const;
  if (pct >= 50) return { title: 'pr.good', note: 'pr.goodNote' } as const;
  return { title: 'pr.keep', note: 'pr.keepNote' } as const;
}

export default function PaperResultsScreen() {
  const router = useRouter();
  const t = useT();
  const language = useSettingsStore((st) => st.language);
  const last = usePapersStore((s) => s.last);
  const reward = useUserStore((s) => s.lastReward);
  const leveledUp = reward?.source === 'paper' && reward.toLevel > reward.fromLevel ? reward.toLevel : null;
  const path = useAcademicPath();
  // A result left over from another academic path is not shown.
  const paper = getPaper(path, last?.paperId);

  const finished = !!last && !!paper;
  // The envelope (canvas "BoshPlus app animations", board 4) plays once as the results arrive.
  const [envelope, setEnvelope] = useState(true);
  const scorePct = last ? Math.round((last.correct / last.total) * 100) : 0;
  const correct = last?.correct ?? 0;
  const total = last?.total ?? 0;
  // Results arrive with a feel that matches the score.
  useEffect(() => {
    if (!finished) return;
    if (scorePct >= 80) haptic.success();
    else haptic.tap();
    // A level-up is its own moment; otherwise the sound says how it went: all right, a pass, or a kind "try again".
    if (leveledUp) playSound('levelUp');
    else playSound(resultSound(correct, total));
  }, [finished, scorePct, leveledUp, correct, total]);

  if (!last || !paper) return <Redirect href="/past-questions" />;

  const subject = getPaperSubject(paper);
  const exam = pathInfo(paper.academicPath);
  const pct = Math.round((last.correct / last.total) * 100);
  const v = verdict(pct);
  const xp = last.correct * 10;
  const paperLine = `${subject.name} · ${exam.short} · ${paper.label}`;
  const mistakes = paper.questions
    .map((question, i) => ({ question, i, picked: last.answers[i] }))
    .filter(({ question, picked }) => picked !== question.correct);

  const p = kp();
  const wrongCount = last.answers.filter((a, i) => a !== paper.questions[i]?.correct && a >= 0).length;
  const blank = last.total - last.correct - wrongCount;
  const share = (
    <ShareCardButton
      label={t('share.result')}
      trigger={(open) => <Btn tone="ghost" icon="ios_share" label={t('share.result')} onPress={open} />}
      card={<PaperShareCard paper={paperLine} correct={last.correct} total={last.total} />}
      cardLabel={t('share.paper.a11y', { paper: paperLine, score: `${last.correct}/${last.total}`, verdict: t(`share.paper.${paperVerdict(pct)}`) })}
    />
  );
  const pieces = [
    { c: '#FFC93C', style: { left: 26, top: 24 } },
    { c: '#22C55E', style: { left: 60, top: 90 } },
    { c: '#FFC93C', style: { right: 30, top: 30 } },
    { c: '#FF8F1F', style: { right: 62, top: 100 } },
  ];
  const tile = (icon: string, fill: boolean, color: string, bg: string, value: string, label: string) => (
    <View style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 12, paddingHorizontal: 4, borderRadius: 16, backgroundColor: bg }}>
      {gamePicture(icon) ? <GameIcon name={icon} size={20} /> : <Ms name={icon} size={20} color={color} fill={fill} />}
      <T k="num" color={color} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {value}
      </T>
      <T k="tag" center color={color} numberOfLines={1}>
        {label}
      </T>
    </View>
  );

  return (
    <>
    <Screen tabBar={false} bottomPad={32}>
      <Hdr inset={false} title={t('pr.title')} onBack={() => router.replace('/past-questions')} backIcon="close" backLabel={t('pr.close')} />
      <View style={{ paddingHorizontal: 16, gap: 16 }}>
        <Rise>
          <Hero style={{ alignItems: 'center', gap: 14, overflow: 'hidden' }}>
            {pct >= TROPHY_PCT ? pieces.map((c, i) => <Confetti key={i} color={c.c} width={8} height={12} style={c.style} delay={i * 90} driftDelay={i * 200} />) : null}
            <T k="tag" color={K.gold} center>
              {paperLine}
            </T>
            <Ring value={pct} color={K.gold} track="rgba(255,255,255,0.18)" hole={p.hero} accessibilityLabel={`${pct}%`}>
              <T k="big" color="#ffffff">{`${pct}%`}</T>
              <T k="tag" color={p.heroSub}>{`${last.correct} / ${last.total}`}</T>
            </Ring>
            <Row gap={10}>
              {pct >= TROPHY_PCT ? (
                <Image source={images.trophy} contentFit="contain" style={{ width: 64, height: 64 }} accessibilityLabel="Ollie holding a trophy" />
              ) : pct < OOPS_PCT ? (
                <Image source={images.oops} contentFit="contain" style={{ width: 64, height: 64 }} accessibilityLabel="Ollie winces kindly" />
              ) : (
                <Image source={images.tutor} contentFit="contain" style={{ width: 64, height: 64 }} accessibilityLabel="Professor Ollie" />
              )}
              <Col f1 gap={2}>
                <T k="h3" color="#ffffff" accessibilityRole="header">
                  {t(v.title)}
                </T>
                <T k="sm" color={p.heroSub}>
                  {t(v.note)}
                </T>
              </Col>
            </Row>
            <Row gap={8} wrap>
              <PopIn delay={300}>
                <KPill xp lg icon="bolt" label={t('pr.xp', { xp })} />
              </PopIn>
              {leveledUp ? (
                <PopIn delay={700}>
                  <KPill fill="gold" lg icon="military_tech" label={t('pr.levelUnlocked', { n: leveledUp })} />
                </PopIn>
              ) : null}
            </Row>
          </Hero>
        </Rise>

        <Row gap={8}>
          {tile('check_circle', true, p.mintInk, p.mintBg, String(last.correct), t('pr.right'))}
          {tile('cancel', true, p.roseInk, p.roseBg, String(wrongCount), t('pr.wrong'))}
          {tile('remove_circle', false, p.sub, p.track, String(Math.max(0, blank)), t('exams.countOpen'))}
          {tile('schedule', true, p.primary, p.tint, mmss(last.seconds), t('pr.time'))}
        </Row>

        <Col gap={10}>
          <Row between gap={8}>
            <T k="h3" accessibilityRole="header">
              {mistakes.length ? t('pr.review') : t('pr.perfect')}
            </T>
            {mistakes.length ? <KPill tone="rose" label={t('pr.toReview', { n: mistakes.length })} /> : null}
          </Row>

          {mistakes.length === 0 ? (
            <KCard flat>
              <Row gap={12}>
                <ArtIcon name="quest-done" size={36} />
                <T k="b" color={p.sub} style={{ flex: 1 }}>
                  {t('pr.perfectBody')}
                </T>
              </Row>
            </KCard>
          ) : (
            mistakes.map(({ question, i, picked }) => (
              <KCard key={question.id} style={{ gap: 10 }}>
                <T k="tag" color={p.sub}>
                  {t('pr.questionN', { n: i + 1 })}
                </T>
                <T w="800">{question.prompt}</T>
                <Row gap={8} top>
                  <Ms name="cancel" size={18} color={p.roseInk} fill />
                  <T k="sm" w="700" color={p.roseInk} style={{ flex: 1 }}>
                    {t('ms.said', { a: question.options[picked] ?? '–' })}
                  </T>
                </Row>
                <Row gap={8} top>
                  <Ms name="check_circle" size={18} color={p.mintInk} fill />
                  <T k="sm" w="800" color={p.mintInk} style={{ flex: 1 }}>
                    {t('ms.answer', { a: question.options[question.correct] })}
                  </T>
                </Row>
                <T k="sm" color={p.sub} style={{ lineHeight: 19 }}>
                  {question.explanation.map((seg) => seg.text).join('')}
                </T>
              </KCard>
            ))
          )}
        </Col>

        <Col gap={10}>
          <Btn tone="violet" icon="auto_awesome" label={t('paper.explain')} onPress={() => (mistakes.length === 0 ? router.push('/tutor') : openTutorWith(paperReviewPrompt(mistakes.map(({ question, picked }) => ({ question, picked })), { subject: subject.name, year: paper.label, score: `${last.correct}/${last.total}` }, language)))} />
          <Btn tone="soft" label={t('pr.again')} icon="refresh" onPress={() => router.replace({ pathname: '/quiz', params: { paper: paper.id } })} />
          {share}
          <LinkBtn center label={t('pr.backPapers')} onPress={() => router.replace('/past-questions')} />
        </Col>
      </View>
    </Screen>
    {envelope ? (
      <PaperEnvelopeMoment
        paper={`${subject.name} · ${paper.label}`}
        pct={pct}
        correct={last.correct}
        total={last.total}
        verdict={t(v.title)}
        strong={pct >= TROPHY_PCT}
        tone={pct >= TROPHY_PCT ? 'good' : pct >= OOPS_PCT ? 'fair' : 'low'}
        onDone={() => setEnvelope(false)}
      />
    ) : null}
    </>
  );
}
