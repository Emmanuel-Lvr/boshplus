import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { images } from '@/assets';
import { AnswerSheet, answerInk } from '@/components/game/AnswerSheet';
import { AnswerTile, type AnswerState } from '@/components/game/AnswerTile';
import { artForSubjectName } from '@/components/hnd/HndUi';
import { Btn, Col, IconBtn, K, LinkBtn, Ms, Rise, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Eyebrow, Rich, SoftCard, TitleRow } from '@/components/kit/SoftParts';
import { CalmScreen } from '@/components/layout/CalmScreen';
import { Screen } from '@/components/layout/Screen';
import { DailyQuestionMoment, type DailySlot } from '@/components/moments/PracticeMoments';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { Reveal } from '@/components/ui/motion';
import { useAnswerInView } from '@/hooks/use-answer-in-view';
import { useListen } from '@/hooks/use-listen';
import { useT } from '@/i18n';
import { dailyRun, dailyWeek, lastSevenDays, type DailyDot } from '@/lib/daily-run';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import { explanationForSpeech, questionForSpeech } from '@/lib/speech-text';
import { useDailyQuestion } from '@/store/dailyQuestion';
import { useSettingsStore } from '@/store/settings';
import { useQuestionBank } from '@/store/question-bank';
import { plain } from '@/widgets/extras';
import { readQuestionInput } from '@/widgets/sync';

const LETTERS = 'ABCD';

/** A day as a short weekday name in the student's language ("Thu"). */
function weekday(key: string, locale: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(locale, { weekday: 'short' }).replace('.', '');
}

/** The days in a row, over the last seven days (canvas "BoshPlus Mistakes + Revision redesign"). */
function RunCard({ run, dots, counted, locale }: { run: number; dots: DailyDot[]; counted: boolean; locale: string }) {
  const t = useT();
  const p = kp();
  const s = soft();
  return (
    <SoftCard style={{ paddingTop: 14, paddingBottom: 12, paddingHorizontal: 12, gap: 11 }}>
      <Row gap={7} wrap style={{ marginHorizontal: 4 }}>
        <ArtIcon name="ui-streak" size={26} />
        <T size={16} lh={22} w="900" style={{ flexGrow: 1 }}>
          {run === 0 ? t('dailyQ.runNone') : run === 1 ? t('dailyQ.runOne') : t('dailyQ.run', { n: run })}
        </T>
        <T k="sm" size={14} lh={19} w="700" color={p.sub}>
          {counted ? t('dailyQ.counted') : t('dailyQ.makeIt', { n: run + 1 })}
        </T>
      </Row>
      <Row>
        {dots.map((dot) => {
          const name = dot.today ? t('dailyQ.today') : weekday(dot.day, locale);
          return (
            <Col key={dot.day} center gap={5} accessible accessibilityLabel={t(dot.on ? 'dailyQ.dayOn' : 'dailyQ.dayOff', { day: name })} style={{ flex: 1 }}>
              <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: dot.on ? K.gold : s.idle, borderWidth: dot.today ? 3 : 0, borderColor: K.violet }}>
                {dot.on ? <Ms name="check" size={18} color="#4a3700" /> : null}
              </View>
              <T k="sm" size={12} lh={15} w={dot.today ? '900' : '700'} color={dot.today ? s.ink : p.sub} numberOfLines={1}>
                {name}
              </T>
            </Col>
          );
        })}
      </Row>
    </SoftCard>
  );
}

/** The Daily Question moment to play: the answer picked, the day it counts for, the week strip and the run of days. */
interface DailyPlay {
  picked: number;
  day: string;
  week: DailySlot[];
  runBefore: number;
  runAfter: number;
}

/**
 * Ollie's question of the day, opened from the home-screen widget. `q` is the saved question's id; `pick`, when the student tapped
 * an answer on the widget, is the answer they chose (0–3), which is checked straight away. Without `pick` they choose here.
 * Nothing is scored: it is a quick check, and "Practise more" leads to the real quiz. The first answer of the day is recorded
 * for the "days in a row" count and plays the turn-over moment (once a day, right or wrong).
 */
export default function DailyQuestion() {
  const { q, pick } = useLocalSearchParams<{ q?: string; pick?: string }>();
  const router = useRouter();
  const t = useT();
  const banks = useQuestionBank((s) => s.banks);
  const question = useMemo(() => {
    for (const bank of Object.values(banks)) {
      const found = bank.questions.find((item) => item.id === q);
      if (found) return found;
    }
    return undefined;
  }, [banks, q]);
  const first = pick !== undefined && /^\d$/.test(pick) && question && Number(pick) < question.options.length ? Number(pick) : null;
  const [picked, setPicked] = useState<number | null>(first);
  const done = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const locale = useSettingsStore((s) => (s.language === 'fr' ? 'fr-FR' : 'en-GB'));
  // Today's first answer counts the day and plays the moment (once a day, right or wrong). `plan` only reads: the day is recorded
  // in the effect below once a moment is on, so a render that runs twice cannot count it twice.
  const plan = (i: number): DailyPlay | null => {
    const today = dayKey();
    const days = useDailyQuestion.getState().days;
    if (!question || days.includes(today)) return null;
    const runBefore = dailyRun(days, today);
    return { picked: i, day: today, week: dailyWeek(days, today).map((dot) => ({ label: weekday(dot.day, locale), on: dot.on, today: dot.today })), runBefore, runAfter: runBefore + 1 };
  };
  // A tap on the widget arrives already answered, so its moment plays on opening.
  const [moment, setMoment] = useState<DailyPlay | null>(() => (first !== null ? plan(first) : null));
  const counted = useRef(first !== null);
  const countDay = moment?.day;
  useEffect(() => {
    if (countDay) useDailyQuestion.getState().markAnswered(countDay);
  }, [countDay]);
  const [today] = useState(() => dayKey());
  const answeredDays = useDailyQuestion((s) => s.days);
  const listen = useListen('daily');
  const { scrollRef, lowTile, bar, onScroll } = useAnswerInView(picked !== null && !moment);
  const subject = useMemo(() => (q ? (readQuestionInput().candidates.find((c) => c.question.id === q)?.subject ?? '') : ''), [q]);

  if (!question) {
    return (
      <CalmScreen
        title={t('dailyQ.title')}
        onBack={done}
        backIcon="close"
        backLabel={t('qz.close')}
        image={images.thinking}
        heading={t('dailyQ.missingTitle')}
        body={t('dailyQ.missing')}
        primary={{ label: t('dailyQ.more'), onPress: () => router.replace('/quiz') }}
        secondary={{ label: t('dailyQ.done'), onPress: done }}
      />
    );
  }

  const right = picked === question.correct;
  const stateFor = (i: number): AnswerState => (picked === null ? 'default' : i === question.correct ? 'correct' : i === picked ? 'incorrect' : 'default');
  const choose = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    if (!counted.current) {
      counted.current = true;
      setMoment(plan(i));
    }
    listen.stop();
    if (i === question.correct) haptic.success();
    else haptic.tap();
  };

  const s = soft();
  const p = kp();
  const prompt = plain(question.prompt);
  const why = question.explanation ? plain(question.explanation) : '';
  const answered = picked !== null;
  const art = artForSubjectName(subject);
  const listening = listen.state !== 'idle';
  const speak = (text: string) => listen.toggle(text);

  return (
    <Screen
      tabBar={false}
      background={s.page}
      bottomPad={24}
      scrollRef={scrollRef}
      onScroll={onScroll}
      footerBackground="transparent"
      footerShadow="none"
      footer={
        answered ? (
          <View ref={bar} collapsable={false}>
            <AnswerSheet right={right} title={right ? t('dailyQ.right') : t('dailyQ.wrong')} sub={t('dailyQ.next')}>
              <Rise delay={120}>
                <Row gap={0} style={{ paddingVertical: 8, paddingLeft: 14, paddingRight: 4, borderRadius: 16, backgroundColor: answerInk(right).bg }}>
                  <Col gap={4} f1 style={{ paddingVertical: 4 }}>
                    {right ? null : <Rich text={t('dailyQ.answer', { answer: `${LETTERS[question.correct]}, ${plain(question.options[question.correct])}` })} lh={22} w="900" color={answerInk(right).ink} />}
                    {why ? <Rich text={why} lh={22} w="700" color={answerInk(right).ink} /> : null}
                  </Col>
                  {why ? <IconBtn icon={listening ? 'stop' : 'volume_up'} label={listening ? t('tutor.stopListening') : t('qz.listenExplain')} color={answerInk(right).ink} onPress={() => speak(explanationForSpeech([{ text: why }]))} /> : null}
                </Row>
              </Rise>
              <Rise delay={190}>
                <Btn tone={right ? 'right' : 'wrong'} label={t('dailyQ.more')} trailingIcon="arrow_forward" onPress={() => router.replace('/quiz')} />
                <LinkBtn center label={t('dailyQ.done')} onPress={done} />
              </Rise>
            </AnswerSheet>
          </View>
        ) : undefined
      }
    >
      <TitleRow title={t('dailyQ.title')} onBack={done} icon="close" label={t('qz.close')} />
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        <RunCard run={dailyRun(answeredDays, today)} dots={lastSevenDays(answeredDays, today)} counted={answeredDays.includes(today)} locale={locale} />
        <SoftCard
          headStyle={{ minHeight: 48, paddingLeft: 12, paddingRight: 4, flexDirection: 'row', alignItems: 'center', gap: 8 }}
          head={
            <>
              <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' }}>
                {art ? <Image source={art} contentFit="contain" style={{ width: 28, height: 28 }} accessible={false} /> : <ArtIcon name="daily-trial" size={28} />}
              </View>
              <View style={{ flex: 1 }}>
                <Eyebrow color="#ffffff">{plain(subject) || t('mo.daily.tag')}</Eyebrow>
              </View>
              {answered ? null : <IconBtn icon={listening ? 'stop' : 'volume_up'} color="#ffffff" label={listening ? t('tutor.stopListening') : t('qz.listenQ')} onPress={() => speak(questionForSpeech(prompt, question.options.map(plain)))} />}
            </>
          }
        >
          <View style={{ padding: 16, paddingTop: 14, paddingBottom: 18 }}>
            <Rich k="h2" size={prompt.length > 110 ? 18 : 22} lh={prompt.length > 110 ? 25 : 29} text={prompt} accessibilityRole="header" />
          </View>
        </SoftCard>
        <Col gap={8}>
          {question.options.map((option, i) => (
            <Reveal key={i} index={i} step={60}>
              <View ref={i === Math.max(question.correct, picked ?? 0) ? lowTile : undefined} collapsable={false}>
                <AnswerTile letter={LETTERS[i] ?? String(i + 1)} text={plain(option)} state={stateFor(i)} disabled={answered} onPress={() => choose(i)} />
              </View>
            </Reveal>
          ))}
        </Col>
        {answered ? null : (
          <T lh={21} w="700" center color={p.sub} style={{ marginTop: 8 }}>
            {t('dailyQ.once')}
          </T>
        )}
      </View>
      {moment ? (
        <DailyQuestionMoment
          subject={plain(subject)}
          question={plain(question.prompt)}
          options={question.options.map(plain)}
          picked={moment.picked}
          correct={question.correct}
          why={question.explanation ? plain(question.explanation) : ''}
          week={moment.week}
          runBefore={moment.runBefore}
          runAfter={moment.runAfter}
          onDone={() => setMoment(null)}
        />
      ) : null}
    </Screen>
  );
}
