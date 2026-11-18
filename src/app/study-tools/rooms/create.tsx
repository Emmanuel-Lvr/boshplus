import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Btn, Col, Field, Foot, Grid, IconBtn, Ico, K, KCard, List, Ms, Note, Rise, Row, RowI, Sect, Seg, Segs, T, Toggle, kp, type SegState, type Tone } from '@/components/kit';
import { OllieLine, difficultyLabel, languageLabel, levelLabel, topicLabel } from '@/components/rooms/RoomUi';
import { Chips, ToolScreen } from '@/components/studytools/parts';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import type { StringKey } from '@/i18n/strings';
import { haptic } from '@/lib/haptics';
import { roomSubjects, roomTopics, subjectName } from '@/rooms/quiz/bank';
import { quizRoomApi, QuizRoomError } from '@/rooms/quiz/api';
import { hasProfanity } from '@/rooms/quiz/profanity';
import {
  AI_MAX_QUESTIONS,
  CUSTOM_MAX_QUESTIONS,
  CUSTOM_MIN_QUESTIONS,
  DIFFICULTIES,
  LEVELS,
  MAX_PLAYER_OPTIONS,
  NAME_MAX,
  PASSWORD_MAX,
  PASSWORD_MIN,
  QUESTION_COUNTS,
  ROOM_LANGUAGES,
  TIME_OPTIONS,
  type Difficulty,
  type QuestionSource,
  type RoomLanguage,
  type RoomLevel,
  type RoomMode,
  type Visibility,
} from '@/rooms/quiz/rules';
import { sharedCountry } from '@/rooms/quiz/store';
import type { CustomQuestion, NewRoomInput } from '@/rooms/quiz/types';
import { useAcademicStore } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';

const STEPS = 4;
const blankQuestion = (): CustomQuestion => ({ prompt: '', options: ['', '', '', ''], correct: 0, explanation: '' });

/**
 * Making a room in four short steps: public or private, what it is about, how the game is played, then a summary to check
 * before creating. With `?room=<id>` the host changes the settings of their room instead (before it starts).
 */
export default function CreateRoom() {
  const t = useT();
  const router = useRouter();
  const params = useLocalSearchParams<{ room?: string }>();
  const editing = typeof params.room === 'string' ? params.room : null;
  const profile = useAcademicStore((s) => s.profile);
  const appLanguage = useSettingsStore((s) => s.language);

  const [step, setStep] = useState(editing ? 2 : 1);
  const [visibility, setVisibility] = useState<Visibility>('public');
  const [name, setName] = useState('');
  const [level, setLevel] = useState<RoomLevel>((profile?.path as RoomLevel | undefined) ?? 'GCE_OL');
  const allSubjects = useMemo(() => roomSubjects(level), [level]);
  const [subject, setSubject] = useState<string>(profile?.subjects?.[0] ?? '');
  const subjectOk = allSubjects.some((s) => s.id === subject) ? subject : (allSubjects.find((s) => s.official)?.id ?? allSubjects[0]?.id ?? '');
  const official = allSubjects.find((s) => s.id === subjectOk)?.official === true;
  const topics = useMemo(() => (subjectOk ? roomTopics(level, subjectOk) : []), [level, subjectOk]);
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty>('mixed');
  const [language, setLanguage] = useState<RoomLanguage>(appLanguage);
  const [count, setCount] = useState<number>(10);
  const [time, setTime] = useState<number>(20);
  const [maxPlayers, setMaxPlayers] = useState<number>(8);
  const [mode, setMode] = useState<RoomMode>('classic');
  const [source, setSource] = useState<QuestionSource>('official');
  const [custom, setCustom] = useState<CustomQuestion[]>([blankQuestion(), blankQuestion(), blankQuestion()]);
  const [password, setPassword] = useState('');
  const [approval, setApproval] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Changing the settings of a room: start from what it has now.
  useEffect(() => {
    if (!editing) return;
    let stale = false;
    quizRoomApi.state(editing, null).then(
      ({ state: s }) => {
        if (stale) return;
        const r = s.room;
        setVisibility(r.visibility);
        setName(r.name);
        setLevel(r.level);
        setSubject(r.subject);
        setTopic(r.topic ?? '');
        setDifficulty(r.difficulty);
        setLanguage(r.language);
        setCount((QUESTION_COUNTS as readonly number[]).includes(r.questionCount) ? r.questionCount : 10);
        setTime(r.timePerQuestion);
        setMaxPlayers(r.maxPlayers);
        setMode(r.mode);
        setSource(r.source === 'custom' ? 'official' : r.source);
        setApproval(r.approval);
      },
      (e) => !stale && setMessage(e instanceof Error ? e.message : t('qr.err.generic')),
    );
    return () => {
      stale = true;
    };
  }, [editing, t]);

  // Official questions only exist for some subjects: elsewhere Ollie writes them, or the host does.
  const effectiveSource: QuestionSource = source === 'official' && !official ? 'ai' : source;
  const effectiveCount = effectiveSource === 'custom' ? custom.length : effectiveSource === 'ai' ? Math.min(count, AI_MAX_QUESTIONS) : count;
  const topicOk = effectiveSource === 'official' ? (topics.includes(topic) ? topic : '') : topic.trim();

  const customProblem = (): string | null => {
    for (const [i, q] of custom.entries()) {
      const opts = q.options.map((o) => o.trim()).filter(Boolean);
      if (q.prompt.trim().length < 3) return t('qr.customNeedsPrompt', { n: i + 1 });
      if (opts.length < 2) return t('qr.customNeedsOptions', { n: i + 1 });
      if (!q.options[q.correct]?.trim()) return t('qr.customNeedsRight', { n: i + 1 });
      if (hasProfanity([q.prompt, ...q.options, q.explanation ?? ''].join(' '))) return t('qr.err.friendly');
    }
    return null;
  };

  const stepProblem = (): string | null => {
    if (step === 2) {
      if (!name.trim()) return t('qr.needName');
      if (hasProfanity(name)) return t('qr.err.friendly');
      if (!subjectOk) return t('qr.needSubject');
    }
    if (step === 3 && effectiveSource === 'custom') return customProblem();
    if (step === 4 && visibility === 'private' && password && (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX)) return t('qr.passwordLength', { min: PASSWORD_MIN, max: PASSWORD_MAX });
    return null;
  };

  const next = () => {
    const problem = stepProblem();
    setMessage(problem);
    if (problem) {
      haptic.error();
      return;
    }
    haptic.tap();
    setStep((s) => Math.min(STEPS, s + 1));
  };

  const back = () => {
    setMessage(null);
    if (step === 1 || (editing && step === 2)) router.back();
    else setStep((s) => s - 1);
  };

  const settings = (): NewRoomInput => ({
    name: name.trim(),
    visibility,
    mode,
    level,
    subject: subjectOk,
    topic: topicOk || null,
    difficulty,
    language,
    questionCount: effectiveSource === 'custom' ? custom.length : count,
    timePerQuestion: time,
    maxPlayers,
    source: effectiveSource,
    ...(visibility === 'private' ? { approval, ...(password ? { password } : {}) } : {}),
    ...(effectiveSource === 'custom'
      ? { questions: custom.map((q) => ({ prompt: q.prompt.trim(), options: q.options.map((o) => o.trim()).filter(Boolean), correct: q.options.slice(0, q.correct).filter((o) => o.trim()).length, explanation: q.explanation?.trim() || undefined })) }
      : {}),
  });

  const submit = async () => {
    const problem = stepProblem();
    if (problem) return setMessage(problem);
    setBusy(true);
    setMessage(null);
    try {
      const a = editing ? await quizRoomApi.settings(editing, settings()) : await quizRoomApi.create(settings(), sharedCountry());
      haptic.success();
      if (editing) router.back();
      else router.replace(`/study-tools/rooms/${a.state.room.id}` as never);
    } catch (e) {
      haptic.error();
      setMessage(e instanceof QuizRoomError ? e.message : t('qr.err.generic'));
    } finally {
      setBusy(false);
    }
  };

  const p = kp();
  const stepName = t(`qr.stepName.${step}` as StringKey);
  const counts = QUESTION_COUNTS.filter((n) => effectiveSource !== 'ai' || n <= AI_MAX_QUESTIONS);
  const stepThrough = (options: readonly number[], value: number, by: 1 | -1) => options[Math.max(0, Math.min(options.length - 1, Math.max(0, options.indexOf(value)) + by))];
  const sources: { id: QuestionSource; title: string; body: string; icon?: string; tone?: Tone }[] = [
    ...(official ? [{ id: 'official' as const, title: t('qr.source.official'), body: t('qr.source.officialBody'), icon: 'quiz', tone: 'blue' as const }] : []),
    { id: 'ai' as const, title: t('qr.source.ai'), body: t('qr.source.aiBody') },
    ...(visibility === 'private' && !editing ? [{ id: 'custom' as const, title: t('qr.source.custom'), body: t('qr.source.customBody'), icon: 'edit_note', tone: 'orange' as const }] : []),
  ];

  return (
    <ToolScreen
      title={editing ? t('qr.changeSettings') : t('qr.create')}
      subtitle={`${t('qr.stepOf', { n: step, total: STEPS })} · ${stepName}`}
      tool="room"
      fallback="/study-tools/rooms"
      footer={
        <Foot>
          <Row gap={10}>
            <Btn tone="ghost" label={t('qr.back')} onPress={back} disabled={busy} style={{ width: 104 }} />
            {step < STEPS ? (
              <Btn flex label={t('qr.next')} trailingIcon="arrow_forward" onPress={next} />
            ) : (
              <Btn flex label={busy ? (effectiveSource === 'ai' ? t('qr.writingQuestions') : t('qr.creating')) : editing ? t('qr.saveSettings') : t('qr.createRoom')} tone={busy ? 'off' : 'primary'} disabled={busy} onPress={submit} />
            )}
          </Row>
        </Foot>
      }
    >
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 24 }}>
        <Segs items={Array.from({ length: STEPS }, (_, i): SegState => (i + 1 < step ? 'ok' : i + 1 === step ? 'on' : 'off'))} accessibilityLabel={t('qr.stepOf', { n: step, total: STEPS })} />

        {step === 1 ? (
          <Rise>
            <Col gap={8}>
              <Sect title={t('qr.whoCanJoin')} />
              <PickCard icon="public" tone="blue" title={t('qr.public')} body={t('qr.publicBody')} selected={visibility === 'public'} onPress={() => setVisibility('public')} />
              <PickCard icon="lock" tone="violet" title={t('qr.private')} body={t('qr.privateBody')} selected={visibility === 'private'} onPress={() => setVisibility('private')} />
            </Col>
          </Rise>
        ) : null}

        {step === 2 ? (
          <Rise>
            <Col gap={10}>
              <Sect title={t('qr.roomDetails')} />
              <T k="lbl">{t('qr.roomName')}</T>
              <Field accessibilityLabel={t('qr.roomName')} value={name} onChangeText={setName} placeholder={t('qr.roomNamePlaceholder')} maxLength={NAME_MAX} />
              <T k="lbl">{t('qr.level')}</T>
              <Chips options={LEVELS.map((l) => ({ id: l, label: levelLabel(l) }))} value={level} onChange={setLevel} label={t('qr.level')} />
              <T k="lbl">{t('qr.subject')}</T>
              <Chips options={allSubjects.map((x) => ({ id: x.id, label: x.name }))} value={subjectOk} onChange={setSubject} label={t('qr.subject')} />
              <T k="lbl">{t('qr.topic')}</T>
              {official && source === 'official' ? (
                <Chips options={[{ id: '', label: t('qr.anyTopic') }, ...topics.map((x) => ({ id: x, label: x }))]} value={topicOk} onChange={setTopic} label={t('qr.topic')} />
              ) : (
                <Field accessibilityLabel={t('qr.topic')} value={topic} onChangeText={setTopic} placeholder={t('qr.topicPlaceholder')} maxLength={120} />
              )}
              <T k="lbl">{t('qr.difficulty')}</T>
              <Seg items={DIFFICULTIES.map((d) => ({ key: d, label: difficultyLabel(t, d) }))} value={difficulty} onChange={setDifficulty} accessibilityLabel={t('qr.difficulty')} />
              <T k="lbl">{t('qr.language')}</T>
              <Seg items={ROOM_LANGUAGES.map((l) => ({ key: l, label: languageLabel(t, l) }))} value={language} onChange={setLanguage} accessibilityLabel={t('qr.language')} />
            </Col>
          </Rise>
        ) : null}

        {step === 3 ? (
          <Rise>
            <Col gap={16}>
              <Col gap={8}>
                <Sect title={t('qr.questionsFrom')} />
                {sources.map((o) => (
                  <PickCard key={o.id} icon={o.icon} tone={o.tone} ollie={o.id === 'ai'} title={o.title} body={o.body} selected={effectiveSource === o.id} onPress={() => setSource(o.id)} />
                ))}
                {!official ? <OllieLine text={t('qr.noOfficialSubject')} /> : null}
                {effectiveSource === 'ai' ? <OllieLine text={t('qr.aiNote', { n: AI_MAX_QUESTIONS })} /> : null}
                {effectiveSource === 'official' && language === 'fr' ? <OllieLine text={t('qr.officialEnglish')} /> : null}
              </Col>

              <Col gap={8}>
                <Sect title={t('qr.gameSettings')} />
                <List>
                  {effectiveSource !== 'custom' ? (
                    <RowI>
                      <Col f1>
                        <T k="b" w="800">
                          {t('qr.questions')}
                        </T>
                        <T k="sm" color={p.sub}>
                          {t('qr.secondsEach', { s: time })}
                        </T>
                      </Col>
                      <Stepper value={effectiveCount} what={t('qr.questions')} onLess={() => setCount(stepThrough(counts, effectiveCount, -1))} onMore={() => setCount(stepThrough(counts, effectiveCount, 1))} />
                    </RowI>
                  ) : null}
                  <RowI last>
                    <Col f1>
                      <T k="b" w="800">
                        {t('qr.players')}
                      </T>
                      <T k="sm" color={p.sub}>
                        {t('qr.upTo', { n: maxPlayers })}
                      </T>
                    </Col>
                    <Stepper value={maxPlayers} what={t('qr.players')} onLess={() => setMaxPlayers(stepThrough(MAX_PLAYER_OPTIONS, maxPlayers, -1))} onMore={() => setMaxPlayers(stepThrough(MAX_PLAYER_OPTIONS, maxPlayers, 1))} />
                  </RowI>
                </List>
                <T k="lbl">{t('qr.timePerQuestion')}</T>
                <Seg items={TIME_OPTIONS.map((n) => ({ key: String(n), label: t('qr.secondsShort', { s: n }) }))} value={String(time)} onChange={(v) => setTime(Number(v))} accessibilityLabel={t('qr.timePerQuestion')} />
                <T k="lbl">{t('qr.gameMode')}</T>
                <Seg items={[{ key: 'classic' as const, label: t('qr.mode.classic') }, { key: 'teams' as const, label: t('qr.mode.teams') }]} value={mode} onChange={setMode} accessibilityLabel={t('qr.gameMode')} />
              </Col>
              {effectiveSource === 'custom' ? <CustomEditor questions={custom} onChange={setCustom} /> : null}
            </Col>
          </Rise>
        ) : null}

        {step === 4 ? (
          <Rise>
            <Col gap={16}>
              <KCard borderColor={K.gold} lipColor="#E0A800" style={{ gap: 12 }}>
                <Row gap={10}>
                  <ArtIcon name={visibility === 'private' ? 'ui-lock' : 'explore-world'} size={36} />
                  <Col f1>
                    <T k="tag" color={p.goldInk}>
                      {visibility === 'private' ? t('qr.private') : t('qr.public')}
                    </T>
                    <T k="h3" numberOfLines={2}>
                      {name.trim()}
                    </T>
                  </Col>
                </Row>
                <Grid cols={2} gap={10}>
                  <Fact label={t('qr.subject')} value={subjectName(subjectOk)} />
                  <Fact label={t('qr.level')} value={levelLabel(level)} />
                  <Fact label={t('qr.topic')} value={topicLabel(t, topicOk || null)} />
                  <Fact label={t('qr.difficulty')} value={difficultyLabel(t, difficulty)} />
                  <Fact label={t('qr.questions')} value={t('qr.questionsTime', { n: effectiveCount, s: time })} />
                  <Fact label={t('qr.players')} value={t('qr.upTo', { n: maxPlayers })} />
                </Grid>
                <T k="sm" color={p.sub}>
                  {[mode === 'teams' ? t('qr.mode.teams') : t('qr.mode.classic'), t(`qr.source.${effectiveSource}`), languageLabel(t, language)].join(' · ')}
                </T>
              </KCard>

              {visibility === 'private' ? (
                <Col gap={8}>
                  <Sect title={t('qr.privateRoom')} />
                  <Field accessibilityLabel={t('qr.passwordOptional')} value={password} onChangeText={setPassword} placeholder={t('qr.passwordOptional')} maxLength={PASSWORD_MAX} secureTextEntry autoCapitalize="none" />
                  <List>
                    <RowI last>
                      <Col f1>
                        <T k="b" w="800">
                          {t('qr.approval')}
                        </T>
                        <T k="sm" color={p.sub}>
                          {t('qr.approvalBody')}
                        </T>
                      </Col>
                      <Toggle on={approval} onChange={setApproval} label={t('qr.approval')} />
                    </RowI>
                  </List>
                </Col>
              ) : null}
              {editing ? null : <Note icon="key">{t('qr.codeExplain')}</Note>}
              <OllieLine text={effectiveSource === 'ai' ? t('qr.ollieWillWrite') : t('qr.looksGreat')} tone="good" />
            </Col>
          </Rise>
        ) : null}

        {message ? (
          <View accessibilityRole="alert" style={{ borderRadius: 16, padding: 12, backgroundColor: p.roseBg }}>
            <T k="sm" w="700" color={p.roseInk}>
              {message}
            </T>
          </View>
        ) : null}
      </Col>
    </ToolScreen>
  );
}

/** One choice in a short list: tinted and ticked when it is the one chosen. */
function PickCard({ icon, tone, ollie, title, body, selected, onPress }: { icon?: string; tone?: Tone; ollie?: boolean; title: string; body: string; selected: boolean; onPress: () => void }) {
  const p = kp();
  return (
    <KCard
      tight
      sel={selected}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${title}. ${body}`}
      onPress={() => {
        haptic.select();
        onPress();
      }}
    >
      <Row gap={12}>
        {ollie ? <Image source={images.tutorAvatar} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors /> : <Ico icon={icon} tone={tone} />}
        <Col f1>
          <T k="b" w="800">
            {title}
          </T>
          <T k="sm" color={p.sub}>
            {body}
          </T>
        </Col>
        {selected ? <Ms name="check_circle" fill color={p.primary} /> : null}
      </Row>
    </KCard>
  );
}

function Stepper({ value, what, onLess, onMore }: { value: number; what: string; onLess: () => void; onMore: () => void }) {
  const t = useT();
  return (
    <Row gap={4}>
      <IconBtn solid icon="remove" label={t('qr.fewer', { what })} onPress={onLess} />
      <T k="num" center style={{ minWidth: 32 }} accessibilityLabel={`${what}: ${value}`}>
        {value}
      </T>
      <IconBtn solid icon="add" label={t('qr.more', { what })} onPress={onMore} />
    </Row>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <Col>
      <T k="tag" color={kp().sub}>
        {label}
      </T>
      <T k="lbl" numberOfLines={2}>
        {value}
      </T>
    </Col>
  );
}

function Input({ label, value, onChange, placeholder, max }: { label: string; value: string; onChange: (v: string) => void; placeholder: string; max: number }) {
  return <Field accessibilityLabel={label} value={value} onChangeText={onChange} placeholder={placeholder} maxLength={max} />;
}

/** The host's own questions (private rooms): a question, up to four answers, which one is right, and why. */
function CustomEditor({ questions, onChange }: { questions: CustomQuestion[]; onChange: (q: CustomQuestion[]) => void }) {
  const t = useT();
  const set = (i: number, patch: Partial<CustomQuestion>) => onChange(questions.map((q, k) => (k === i ? { ...q, ...patch } : q)));
  const p = kp();
  return (
    <Col gap={10}>
      <Sect title={t('qr.yourQuestions', { n: questions.length })} />
      {questions.map((q, i) => (
        <KCard key={i} tight style={{ gap: 8 }}>
          <Row gap={8} between>
            <T k="b" w="800">
              {t('qr.questionN', { n: i + 1 })}
            </T>
            {questions.length > CUSTOM_MIN_QUESTIONS ? <IconBtn icon="delete" color={p.roseInk} label={t('qr.removeQuestion', { n: i + 1 })} onPress={() => onChange(questions.filter((_, k) => k !== i))} /> : null}
          </Row>
          <Input label={t('qr.questionN', { n: i + 1 })} value={q.prompt} onChange={(v) => set(i, { prompt: v })} placeholder={t('qr.questionPlaceholder')} max={300} />
          {q.options.map((o, k) => (
            <Row key={k} gap={8}>
              <Pressable accessibilityRole="radio" accessibilityState={{ checked: q.correct === k }} accessibilityLabel={t('qr.markRight', { letter: 'ABCD'[k] })} onPress={() => set(i, { correct: k })} style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: q.correct === k ? p.mintBg : p.track }}>
                <Ms name={q.correct === k ? 'check_circle' : 'radio_button_unchecked'} fill={q.correct === k} size={22} color={q.correct === k ? p.mintInk : p.mute} />
              </Pressable>
              <View style={{ flex: 1 }}>
                <Input label={t('qr.answerN', { letter: 'ABCD'[k] })} value={o} onChange={(v) => set(i, { options: q.options.map((x, m) => (m === k ? v : x)) })} placeholder={t('qr.answerN', { letter: 'ABCD'[k] })} max={120} />
              </View>
            </Row>
          ))}
          <Input label={t('qr.whyRight')} value={q.explanation ?? ''} onChange={(v) => set(i, { explanation: v })} placeholder={t('qr.whyRight')} max={300} />
        </KCard>
      ))}
      {questions.length < CUSTOM_MAX_QUESTIONS ? <Btn sm tone="soft" icon="add" label={t('qr.addQuestion')} onPress={() => onChange([...questions, blankQuestion()])} /> : null}
    </Col>
  );
}
