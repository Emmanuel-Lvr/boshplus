import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Switch, TextInput, View } from 'react-native';

import { Chips, ToolScreen } from '@/components/studytools/parts';
import { OllieLine, SectionTitle, difficultyLabel, languageLabel, levelLabel, topicLabel } from '@/components/rooms/RoomUi';
import { Icon } from '@/components/ui/Icon';
import { Rise } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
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
import { colors, FONT_SCALE_CAP } from '@/theme';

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

  return (
    <ToolScreen title={editing ? t('qr.changeSettings') : t('qr.create')} subtitle={t('qr.stepOf', { n: step, total: STEPS })} tool="room" fallback="/study-tools/rooms">
      <View className="gap-space-md px-gutter pb-space-xl">
        <View className="flex-row gap-1.5" accessible accessibilityRole="progressbar" accessibilityLabel={t('qr.stepOf', { n: step, total: STEPS })}>
          {Array.from({ length: STEPS }, (_, i) => (
            <View key={i} className="h-2 flex-1 rounded-full" style={{ backgroundColor: i < step ? colors['primary-container'] : colors['surface-container-high'] }} />
          ))}
        </View>

        {step === 1 ? (
          <Rise>
            <View className="gap-space-sm">
              <Text variant="headline-sm" accessibilityRole="header">
                {t('qr.whoCanJoin')}
              </Text>
              <TypeCard icon="public" title={t('qr.public')} body={t('qr.publicBody')} selected={visibility === 'public'} onPress={() => setVisibility('public')} />
              <TypeCard icon="lock" title={t('qr.private')} body={t('qr.privateBody')} selected={visibility === 'private'} onPress={() => setVisibility('private')} />
            </View>
          </Rise>
        ) : null}

        {step === 2 ? (
          <Rise>
            <View className="gap-space-sm">
              <Text variant="headline-sm" accessibilityRole="header">
                {t('qr.roomDetails')}
              </Text>
              <Input label={t('qr.roomName')} value={name} onChange={setName} placeholder={t('qr.roomNamePlaceholder')} max={NAME_MAX} />
              <SectionTitle>{t('qr.level')}</SectionTitle>
              <Chips options={LEVELS.map((l) => ({ id: l, label: levelLabel(l) }))} value={level} onChange={setLevel} label={t('qr.level')} />
              <SectionTitle>{t('qr.subject')}</SectionTitle>
              <Chips options={allSubjects.map((s) => ({ id: s.id, label: s.name }))} value={subjectOk} onChange={setSubject} label={t('qr.subject')} />
              <SectionTitle>{t('qr.topic')}</SectionTitle>
              {official && source === 'official' ? (
                <Chips options={[{ id: '', label: t('qr.anyTopic') }, ...topics.map((x) => ({ id: x, label: x }))]} value={topicOk} onChange={setTopic} label={t('qr.topic')} />
              ) : (
                <Input label={t('qr.topic')} value={topic} onChange={setTopic} placeholder={t('qr.topicPlaceholder')} max={120} />
              )}
              <SectionTitle>{t('qr.difficulty')}</SectionTitle>
              <Chips options={DIFFICULTIES.map((d) => ({ id: d, label: difficultyLabel(t, d) }))} value={difficulty} onChange={setDifficulty} label={t('qr.difficulty')} />
              <SectionTitle>{t('qr.language')}</SectionTitle>
              <Chips options={ROOM_LANGUAGES.map((l) => ({ id: l, label: languageLabel(t, l) }))} value={language} onChange={setLanguage} label={t('qr.language')} />
            </View>
          </Rise>
        ) : null}

        {step === 3 ? (
          <Rise>
            <View className="gap-space-sm">
              <Text variant="headline-sm" accessibilityRole="header">
                {t('qr.gameSettings')}
              </Text>
              <SectionTitle>{t('qr.questionsFrom')}</SectionTitle>
              <Chips
                options={[
                  ...(official ? [{ id: 'official' as const, label: t('qr.source.official') }] : []),
                  { id: 'ai' as const, label: t('qr.source.ai') },
                  ...(visibility === 'private' && !editing ? [{ id: 'custom' as const, label: t('qr.source.custom') }] : []),
                ]}
                value={effectiveSource}
                onChange={setSource}
                label={t('qr.questionsFrom')}
              />
              {!official ? <OllieLine text={t('qr.noOfficialSubject')} /> : null}
              {effectiveSource === 'ai' ? <OllieLine text={t('qr.aiNote', { n: AI_MAX_QUESTIONS })} /> : null}
              {effectiveSource === 'official' && language === 'fr' ? <OllieLine text={t('qr.officialEnglish')} /> : null}
              {effectiveSource !== 'custom' ? (
                <>
                  <SectionTitle>{t('qr.howManyQuestions')}</SectionTitle>
                  <Chips options={QUESTION_COUNTS.filter((n) => effectiveSource !== 'ai' || n <= AI_MAX_QUESTIONS).map((n) => ({ id: String(n), label: String(n) }))} value={String(Math.min(count, effectiveSource === 'ai' ? AI_MAX_QUESTIONS : count))} onChange={(v) => setCount(Number(v))} label={t('qr.howManyQuestions')} />
                </>
              ) : null}
              <SectionTitle>{t('qr.timePerQuestion')}</SectionTitle>
              <Chips options={TIME_OPTIONS.map((n) => ({ id: String(n), label: t('qr.secondsShort', { s: n }) }))} value={String(time)} onChange={(v) => setTime(Number(v))} label={t('qr.timePerQuestion')} />
              <SectionTitle>{t('qr.maxPlayers')}</SectionTitle>
              <Chips options={MAX_PLAYER_OPTIONS.map((n) => ({ id: String(n), label: String(n) }))} value={String(maxPlayers)} onChange={(v) => setMaxPlayers(Number(v))} label={t('qr.maxPlayers')} />
              <SectionTitle>{t('qr.gameMode')}</SectionTitle>
              <Chips options={[{ id: 'classic' as const, label: t('qr.mode.classic') }, { id: 'teams' as const, label: t('qr.mode.teams') }]} value={mode} onChange={setMode} label={t('qr.gameMode')} />
              {effectiveSource === 'custom' ? <CustomEditor questions={custom} onChange={setCustom} /> : null}
            </View>
          </Rise>
        ) : null}

        {step === 4 ? (
          <Rise>
            <View className="gap-space-md">
              <View className="gap-space-sm rounded-3xl p-space-md" style={{ backgroundColor: colors.hero, boxShadow: `0 5px 0 0 ${colors['hero-edge']}` }}>
                <View className="flex-row items-center gap-space-sm">
                  <View className="h-14 w-14 items-center justify-center rounded-2xl" style={{ backgroundColor: 'rgba(255,255,255,0.16)' }}>
                    <Icon name="local_fire_department" size={32} color={colors['secondary-container']} />
                  </View>
                  <View className="min-w-0 flex-1">
                    <Text variant="headline-sm" weight="900" style={{ color: colors['on-primary'] }}>
                      {name.trim()}
                    </Text>
                    <View className="flex-row items-center gap-1">
                      <Icon name={visibility === 'private' ? 'lock' : 'public'} size={16} color="rgba(255,255,255,0.9)" />
                      <Text variant="label-md" weight="800" style={{ color: 'rgba(255,255,255,0.9)' }}>
                        {visibility === 'private' ? t('qr.private') : t('qr.public')}
                      </Text>
                    </View>
                  </View>
                </View>
                <View className="flex-row flex-wrap gap-2">
                  <Fact label={t('qr.subject')} value={subjectName(subjectOk)} />
                  <Fact label={t('qr.level')} value={levelLabel(level)} />
                  <Fact label={t('qr.topic')} value={topicLabel(t, topicOk || null)} />
                  <Fact label={t('qr.difficulty')} value={difficultyLabel(t, difficulty)} />
                  <Fact label={t('qr.questions')} value={t('qr.questionsTime', { n: effectiveCount, s: time })} />
                  <Fact label={t('qr.players')} value={t('qr.upTo', { n: maxPlayers })} />
                </View>
                <Text variant="label-md" weight="800" style={{ color: 'rgba(255,255,255,0.9)' }}>
                  {[mode === 'teams' ? t('qr.mode.teams') : t('qr.mode.classic'), t(`qr.source.${effectiveSource}`), languageLabel(t, language)].join(' · ')}
                </Text>
              </View>

              {visibility === 'private' ? (
                <View className="gap-space-sm rounded-3xl bg-surface-container-lowest p-space-md" style={{ borderWidth: 1, borderColor: colors['outline-variant'] }}>
                  <SectionTitle>{t('qr.privateRoom')}</SectionTitle>
                  {editing ? null : (
                    <Text variant="body-sm" className="text-on-surface-variant">
                      {t('qr.codeExplain')}
                    </Text>
                  )}
                  <Input label={t('qr.passwordOptional')} value={password} onChange={setPassword} placeholder={t('qr.passwordOptional')} max={PASSWORD_MAX} secure />
                  <View className="min-h-[52px] flex-row items-center gap-space-sm">
                    <View className="min-w-0 flex-1">
                      <Text variant="body-md" weight="800">
                        {t('qr.approval')}
                      </Text>
                      <Text variant="label-md" className="text-on-surface-variant">
                        {t('qr.approvalBody')}
                      </Text>
                    </View>
                    <Switch accessibilityLabel={t('qr.approval')} value={approval} onValueChange={setApproval} />
                  </View>
                </View>
              ) : null}
              <OllieLine text={effectiveSource === 'ai' ? t('qr.ollieWillWrite') : t('qr.looksGreat')} tone="good" />
            </View>
          </Rise>
        ) : null}

        {message ? (
          <View accessibilityRole="alert" className="rounded-2xl p-space-sm" style={{ backgroundColor: colors['error-container'] }}>
            <Text variant="body-sm" weight="700" style={{ color: colors['on-error-container'] }}>
              {message}
            </Text>
          </View>
        ) : null}

        <View className="flex-row gap-space-sm">
          <View style={{ flex: 1 }}>
            <TactileButton label={t('qr.back')} tone="soft" size="md" onPress={back} disabled={busy} />
          </View>
          <View style={{ flex: 2 }}>
            {step < STEPS ? (
              <TactileButton label={t('qr.next')} trailingIcon="arrow_forward" size="md" onPress={next} />
            ) : (
              <TactileButton
                label={busy ? (effectiveSource === 'ai' ? t('qr.writingQuestions') : t('qr.creating')) : editing ? t('qr.saveSettings') : t('qr.createRoom')}
                leadingIcon={editing ? 'check' : 'add_circle'}
                size="md"
                disabled={busy}
                onPress={submit}
              />
            )}
          </View>
        </View>
      </View>
    </ToolScreen>
  );
}

function TypeCard({ icon, title, body, selected, onPress }: { icon: string; title: string; body: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${title}. ${body}`}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      className="min-h-[88px] flex-row items-center gap-space-sm rounded-3xl p-space-md"
      style={{
        backgroundColor: selected ? colors['primary-fixed'] : colors['surface-container-lowest'],
        borderWidth: 2,
        borderColor: selected ? colors['primary-container'] : colors['outline-variant'],
        boxShadow: `0 4px 0 0 ${selected ? colors['primary-container'] : colors['outline-variant']}`,
      }}
    >
      <Icon name={icon} size={32} color={colors.primary} />
      <View className="min-w-0 flex-1">
        <Text variant="body-lg" weight="900">
          {title}
        </Text>
        <Text variant="body-sm" className="text-on-surface-variant">
          {body}
        </Text>
      </View>
      <Icon name={selected ? 'radio_button_checked' : 'radio_button_unchecked'} size={24} color={selected ? colors.primary : colors.outline} />
    </Pressable>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View className="gap-0.5 rounded-2xl px-3 py-2" style={{ backgroundColor: 'rgba(255,255,255,0.12)', flexBasis: '46%', flexGrow: 1 }}>
      <Text variant="label-md" style={{ color: 'rgba(255,255,255,0.85)' }}>
        {label}
      </Text>
      <Text variant="body-md" weight="900" style={{ color: colors['on-primary'] }} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function Input({ label, value, onChange, placeholder, max, secure }: { label: string; value: string; onChange: (v: string) => void; placeholder: string; max: number; secure?: boolean }) {
  return (
    <TextInput
      maxFontSizeMultiplier={FONT_SCALE_CAP.input}
      accessibilityLabel={label}
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={colors.outline}
      maxLength={max}
      secureTextEntry={secure}
      autoCapitalize={secure ? 'none' : 'sentences'}
      style={{ minHeight: 52, borderRadius: 16, paddingHorizontal: 14, fontSize: 16, fontWeight: '700', color: colors['on-surface'], backgroundColor: colors['surface-container-lowest'], borderWidth: 2, borderColor: colors['outline-variant'] }}
    />
  );
}

/** The host's own questions (private rooms): a question, up to four answers, which one is right, and why. */
function CustomEditor({ questions, onChange }: { questions: CustomQuestion[]; onChange: (q: CustomQuestion[]) => void }) {
  const t = useT();
  const set = (i: number, patch: Partial<CustomQuestion>) => onChange(questions.map((q, k) => (k === i ? { ...q, ...patch } : q)));
  return (
    <View className="gap-space-sm">
      <SectionTitle>{t('qr.yourQuestions', { n: questions.length })}</SectionTitle>
      {questions.map((q, i) => (
        <View key={i} className="gap-2 rounded-3xl bg-surface-container-lowest p-space-sm" style={{ borderWidth: 1, borderColor: colors['outline-variant'] }}>
          <View className="flex-row items-center justify-between">
            <Text variant="body-md" weight="900">
              {t('qr.questionN', { n: i + 1 })}
            </Text>
            {questions.length > CUSTOM_MIN_QUESTIONS ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t('qr.removeQuestion', { n: i + 1 })} onPress={() => onChange(questions.filter((_, k) => k !== i))} className="h-11 w-11 items-center justify-center rounded-xl">
                <Icon name="delete" size={22} color={colors.error} />
              </Pressable>
            ) : null}
          </View>
          <Input label={t('qr.questionN', { n: i + 1 })} value={q.prompt} onChange={(v) => set(i, { prompt: v })} placeholder={t('qr.questionPlaceholder')} max={300} />
          {q.options.map((o, k) => (
            <View key={k} className="flex-row items-center gap-2">
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: q.correct === k }}
                accessibilityLabel={t('qr.markRight', { letter: 'ABCD'[k] })}
                onPress={() => set(i, { correct: k })}
                className="h-12 w-12 items-center justify-center rounded-xl"
                style={{ backgroundColor: q.correct === k ? colors['secondary-fixed'] : colors['surface-container'] }}
              >
                <Icon name={q.correct === k ? 'check_circle' : 'radio_button_unchecked'} size={22} color={q.correct === k ? colors['on-secondary-fixed'] : colors.outline} />
              </Pressable>
              <View className="flex-1">
                <Input label={t('qr.answerN', { letter: 'ABCD'[k] })} value={o} onChange={(v) => set(i, { options: q.options.map((x, m) => (m === k ? v : x)) })} placeholder={t('qr.answerN', { letter: 'ABCD'[k] })} max={120} />
              </View>
            </View>
          ))}
          <Input label={t('qr.whyRight')} value={q.explanation ?? ''} onChange={(v) => set(i, { explanation: v })} placeholder={t('qr.whyRight')} max={300} />
        </View>
      ))}
      {questions.length < CUSTOM_MAX_QUESTIONS ? <TactileButton label={t('qr.addQuestion')} leadingIcon="add" tone="soft" size="md" onPress={() => onChange([...questions, blankQuestion()])} /> : null}
    </View>
  );
}
