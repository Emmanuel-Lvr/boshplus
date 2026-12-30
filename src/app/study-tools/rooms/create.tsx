import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { images } from '@/assets';
import { Btn, Col, Field, IconBtn, Ico, KCard, Ms, Row, Sect, T, Toggle, kp, type Tone } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard, SoftChip } from '@/components/kit/SoftParts';
import { OllieLine, difficultyLabel, languageLabel, levelLabel, roomSubjectLook } from '@/components/rooms/RoomUi';
import { paintAt, useStageSize } from '@/components/rooms/stage/look';
import { Pick, Plate, Trouble } from '@/components/rooms/stage/parts';
import { Stage } from '@/components/rooms/stage/Stage';
import { StageFrame } from '@/components/rooms/stage/StageFrame';
import { Stand } from '@/components/rooms/stage/Stand';
import { Chips } from '@/components/studytools/parts';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { quizRoomApi, QuizRoomError } from '@/rooms/quiz/api';
import { roomSubjects, roomTopics, subjectName } from '@/rooms/quiz/bank';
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
import { useUserStore } from '@/store/user';

const HEIGHT = 274;
/** Where the stands come up as the number of players grows, and who stands there: nobody yet. */
const PLACES = [195, 121, 269, 47, 343];
const blankQuestion = (): CustomQuestion => ({ prompt: '', options: ['', '', '', ''], correct: 0, explanation: '' });

/**
 * Making a battle on one page: the subject, how many players and questions, and who can join. Everything else has a good
 * default under "More choices". With `?room=<id>` the host changes the settings of their room instead (before it starts).
 */
export default function CreateBattle() {
  const t = useT();
  const router = useRouter();
  const params = useLocalSearchParams<{ room?: string }>();
  const editing = typeof params.room === 'string' ? params.room : null;
  const profile = useAcademicStore((s) => s.profile);
  const appLanguage = useSettingsStore((s) => s.language);
  const avatar = useUserStore((s) => s.avatar);
  const size = useStageSize(HEIGHT);

  const [more, setMore] = useState(false);
  const [visibility, setVisibility] = useState<Visibility>('private');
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
  const effectiveSource: QuestionSource = source === 'official' || (source === 'custom' && visibility === 'public') ? (official ? 'official' : 'ai') : source;
  const effectiveCount = effectiveSource === 'custom' ? custom.length : effectiveSource === 'ai' ? Math.min(count, AI_MAX_QUESTIONS) : count;
  const topicOk = effectiveSource === 'official' ? (topics.includes(topic) ? topic : '') : topic.trim();
  // The question itself, then about ten seconds for the answer and the race.
  const minutes = Math.max(1, Math.round((effectiveCount * (time + 10)) / 60));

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

  /** What is wrong, and whether the answer is under "More choices". */
  const problem = (): { text: string; more?: boolean } | null => {
    if (!subjectOk) return { text: t('qr.needSubject') };
    if (hasProfanity(name)) return { text: t('qr.err.friendly'), more: true };
    if (visibility === 'private' && password && (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX)) return { text: t('qr.passwordLength', { min: PASSWORD_MIN, max: PASSWORD_MAX }), more: true };
    const own = effectiveSource === 'custom' ? customProblem() : null;
    return own ? { text: own, more: true } : null;
  };

  const settings = (): NewRoomInput => ({
    name: (name.trim() || t('qr.battleOf', { subject: subjectName(subjectOk) })).slice(0, NAME_MAX),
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
    const wrong = problem();
    setMessage(wrong?.text ?? null);
    if (wrong) {
      haptic.error();
      if (wrong.more) setMore(true);
      return;
    }
    setBusy(true);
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
  const counts = QUESTION_COUNTS.filter((n) => effectiveSource !== 'ai' || n <= AI_MAX_QUESTIONS);
  const at = Math.max(0, (MAX_PLAYER_OPTIONS as readonly number[]).indexOf(maxPlayers));
  const players = (by: 1 | -1) => setMaxPlayers(MAX_PLAYER_OPTIONS[Math.max(0, Math.min(MAX_PLAYER_OPTIONS.length - 1, at + by))]);
  const sources: { id: QuestionSource; title: string; body: string; icon?: string; tone?: Tone }[] = [
    ...(official ? [{ id: 'official' as const, title: t('qr.source.official'), body: t('qr.source.officialBody'), icon: 'quiz', tone: 'blue' as const }] : []),
    { id: 'ai' as const, title: t('qr.source.ai'), body: t('qr.source.aiBody') },
    ...(visibility === 'private' && !editing ? [{ id: 'custom' as const, title: t('qr.source.custom'), body: t('qr.source.customBody'), icon: 'edit_note', tone: 'orange' as const }] : []),
  ];
  const standing = Math.min(PLACES.length, maxPlayers);

  return (
    <StageFrame
      title={editing ? t('qr.changeSettings') : t('qr.create')}
      backLabel={t('qr.back')}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/study-tools/rooms' as never))}
      stage={
        <Stage size={size} floor={44}>
          {PLACES.slice(0, standing).map((x, i) => (
            <Stand key={x} avatar={i === 0 ? avatar : null} name={i === 0 ? t('qr.you') : t('qr.open')} paint={paintAt(i)} empty={i > 0} x={size.x(x)} y={size.y(262)} s={0.62 * size.k} rise delay={i * 70} />
          ))}
          {maxPlayers > standing ? (
            <Animated.View key={maxPlayers} entering={FadeInDown.duration(200)} style={{ position: 'absolute', right: 14, top: size.y(120) }}>
              <Plate label={t('qr.nMore', { n: maxPlayers - standing })} />
            </Animated.View>
          ) : null}
        </Stage>
      }
      footer={<Btn tone="gold" label={busy ? (effectiveSource === 'ai' ? t('qr.writingQuestions') : t('qr.creating')) : editing ? t('qr.saveSettings') : t('qr.createRoom')} disabled={busy} onPress={submit} />}
    >
      <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={t('qr.subject')} style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 2 }}>
        {allSubjects.map((x) => (
          <SoftChip key={x.id} label={x.name} art={roomSubjectLook(x.id).art} on={x.id === subjectOk} onPress={() => setSubject(x.id)} />
        ))}
      </ScrollView>

      <SoftCard style={{ marginTop: 10, paddingHorizontal: 14, paddingTop: 6, paddingBottom: 14 }}>
        <Row between style={{ minHeight: 60 }}>
          <View>
            <T size={16} lh={20} w="900">
              {t('qr.players')}
            </T>
            <T size={13} lh={17} w="700" color={p.sub}>
              {t('qr.playersRange')}
            </T>
          </View>
          <Row gap={10}>
            <StepBtn icon="remove" label={t('qr.fewer', { what: t('qr.players') })} off={at === 0} onPress={() => players(-1)} />
            <T size={19} lh={24} w="900" center accessibilityLabel={`${t('qr.players')}: ${maxPlayers}`} style={{ minWidth: 28 }}>
              {maxPlayers}
            </T>
            <StepBtn icon="add" label={t('qr.more', { what: t('qr.players') })} off={at === MAX_PLAYER_OPTIONS.length - 1} onPress={() => players(1)} />
          </Row>
        </Row>
        {effectiveSource !== 'custom' ? (
          <>
            <Label text={t('qr.questions')} note={t('qr.aboutMin', { q: effectiveCount, m: minutes })} />
            <Pick label={t('qr.questions')} value={effectiveCount} onChange={setCount} items={counts.map((n) => ({ key: n, label: String(n), a11y: t('qr.nQuestions', { n }) }))} />
          </>
        ) : null}
        <Label text={t('qr.secondsForEach')} note={effectiveSource === 'custom' ? t('qr.aboutMin', { q: effectiveCount, m: minutes }) : undefined} />
        <Pick label={t('qr.secondsForEach')} value={time} onChange={setTime} items={TIME_OPTIONS.map((n) => ({ key: n, label: String(n), a11y: t('qr.nSeconds', { s: n }) }))} />
        <View style={{ height: 14 }} />
        <Pick label={t('qr.whoCanJoin')} value={visibility} onChange={setVisibility} items={[{ key: 'private', label: t('qr.friendsCode') }, { key: 'public', label: t('qr.anyone') }]} />
        <View style={{ height: 8 }} />
        <Pick label={t('qr.gameMode')} value={mode} onChange={setMode} items={[{ key: 'classic', label: t('qr.mode.classic') }, { key: 'teams', label: t('qr.mode.teams') }]} />
      </SoftCard>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: more }}
        accessibilityLabel={`${t('qr.moreChoices')}. ${t('qr.moreChoicesSub')}`}
        onPress={() => {
          haptic.tap();
          setMore((m) => !m);
        }}
        style={{ minHeight: 56, marginTop: 8, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', gap: 8 }}
      >
        <View style={{ flex: 1 }}>
          <T size={16} lh={20} w="900">
            {t('qr.moreChoices')}
          </T>
          <T size={13} lh={17} w="700" color={p.sub}>
            {t('qr.moreChoicesSub')}
          </T>
        </View>
        <Ms name={more ? 'expand_less' : 'expand_more'} size={26} color={soft().ink} />
      </Pressable>

      {more ? (
        <Animated.View entering={FadeInDown.duration(250)}>
          <SoftCard style={{ gap: 8 }}>
            <Label first text={t('qr.roomName')} />
            <Field accessibilityLabel={t('qr.roomName')} value={name} onChangeText={setName} placeholder={t('qr.battleOf', { subject: subjectName(subjectOk) })} maxLength={NAME_MAX} />
            <Label text={t('qr.level')} />
            <Pick label={t('qr.level')} value={level} onChange={setLevel} items={LEVELS.map((l) => ({ key: l, label: levelLabel(l) }))} />
            <Label text={t('qr.topic')} />
            {official && source === 'official' ? (
              <Chips options={[{ id: '', label: t('qr.anyTopic') }, ...topics.map((x) => ({ id: x, label: x }))]} value={topicOk} onChange={setTopic} label={t('qr.topic')} />
            ) : (
              <Field accessibilityLabel={t('qr.topic')} value={topic} onChangeText={setTopic} placeholder={t('qr.topicPlaceholder')} maxLength={120} />
            )}
            <Label text={t('qr.difficulty')} />
            <Pick label={t('qr.difficulty')} value={difficulty} onChange={setDifficulty} items={DIFFICULTIES.map((d) => ({ key: d, label: difficultyLabel(t, d) }))} />
            <Label text={t('qr.language')} />
            <Pick label={t('qr.language')} value={language} onChange={setLanguage} items={ROOM_LANGUAGES.map((l) => ({ key: l, label: languageLabel(t, l) }))} />
            <Label text={t('qr.questionsFrom')} />
            {sources.map((o) => (
              <PickCard key={o.id} icon={o.icon} tone={o.tone} ollie={o.id === 'ai'} title={o.title} body={o.body} selected={effectiveSource === o.id} onPress={() => setSource(o.id)} />
            ))}
            {visibility === 'private' ? (
              <>
                <Label text={t('qr.passwordOptional')} />
                <Field accessibilityLabel={t('qr.passwordOptional')} value={password} onChangeText={setPassword} placeholder={t('qr.passwordOptional')} maxLength={PASSWORD_MAX} secureTextEntry autoCapitalize="none" />
                <Row gap={12} between style={{ minHeight: 60 }}>
                  <View style={{ flex: 1 }}>
                    <T size={16} lh={20} w="900">
                      {t('qr.approval')}
                    </T>
                    <T size={13} lh={17} w="700" color={p.sub}>
                      {t('qr.approvalBody')}
                    </T>
                  </View>
                  <Toggle on={approval} onChange={setApproval} label={t('qr.approval')} />
                </Row>
              </>
            ) : null}
          </SoftCard>
        </Animated.View>
      ) : null}

      <Col gap={10} style={{ marginTop: 6 }}>
        {!official ? <OllieLine text={t('qr.noOfficialSubject')} /> : null}
        {effectiveSource === 'ai' ? <OllieLine text={t('qr.aiNote', { n: AI_MAX_QUESTIONS })} /> : null}
        {effectiveSource === 'official' && language === 'fr' ? <OllieLine text={t('qr.officialEnglish')} /> : null}
        {effectiveSource === 'custom' ? <CustomEditor questions={custom} onChange={setCustom} /> : null}
        {message ? <Trouble text={message} /> : null}
      </Col>
    </StageFrame>
  );
}

const Label = ({ text, note, first }: { text: string; note?: string; first?: boolean }) => (
  <Row between gap={8} style={{ alignItems: 'baseline', marginTop: first ? 0 : 12, marginBottom: 7 }}>
    <T size={16} lh={20} w="900">
      {text}
    </T>
    {note ? (
      <T size={14} lh={18} w="700" color={kp().sub} style={{ flexShrink: 1 }}>
        {note}
      </T>
    ) : null}
  </Row>
);

function StepBtn({ icon, label, off, onPress }: { icon: string; label: string; off: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off }}
      disabled={off}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: soft().track, opacity: off ? 0.4 : 1 }}
    >
      <Ms name={icon} size={24} color={soft().ink} />
    </Pressable>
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
