import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View, type ScrollViewInstance } from 'react-native';

import type { AcademicPath } from '@/academic/types';
import { images } from '@/assets';
import { AnimatedOllie } from '@/components/ollie/AnimatedOllie';
import { SwapIn } from '@/components/ui/motion';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useScanFavourites } from '@/smartscan/favourites';
import { questionTitle, smartScanApi, SmartScanError, type AskMode, type ScanPaper, type ScanQuestion, type SearchHit } from '@/smartscan/api';
import { colors, FONT_SCALE_CAP } from '@/theme';

import { MathText } from './MathText';
import { marksLabel } from './ScanParts';

type Action = 'explain' | 'solve' | 'hint' | 'breakdown' | 'similar' | 'related' | 'favourite' | 'practise';

const ACTIONS: { id: Action; label: string; icon: string }[] = [
  { id: 'explain', label: 'Explain', icon: 'menu_book' },
  { id: 'solve', label: 'Solve', icon: 'calculate' },
  { id: 'hint', label: 'Hint', icon: 'lightbulb' },
  { id: 'breakdown', label: 'Break down', icon: 'account_tree' },
  { id: 'similar', label: 'Similar', icon: 'content_copy' },
  { id: 'related', label: 'Related', icon: 'hub' },
  { id: 'favourite', label: 'Favourite', icon: 'star' },
  { id: 'practise', label: 'Practise', icon: 'edit_note' },
];

const ASKED: Record<Exclude<AskMode, 'ask' | 'check'>, string> = {
  explain: 'Explain this question',
  solve: 'Show me a full solution',
  hint: 'Give me a hint',
  breakdown: 'Break it down into steps',
  similar: 'Give me similar questions to practise',
};

interface Turn {
  role: 'user' | 'assistant';
  content: string;
  mode: AskMode;
  step?: number;
  failed?: boolean;
}

export type InitialAction = Exclude<Action, 'favourite'> | null;

/**
 * Ask AI on ONE question. Ollie gets the question as stored on our server (never text from the app), and every action is
 * a real request: explanations, worked solutions, hints one at a time, steps, new practice questions, and marking a
 * written answer. Related questions come from the library itself, not from the AI.
 */
export function AskPanel({ path, question, paper, initial = null, onChangeQuestion }: { path: AcademicPath; question: ScanQuestion; paper: ScanPaper; initial?: InitialAction; onChangeQuestion?: () => void }) {
  const router = useRouter();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const asking = useRef(false);
  const [draft, setDraft] = useState('');
  const [practising, setPractising] = useState(false);
  const [related, setRelated] = useState<SearchHit[] | null | 'loading' | 'error'>(null);
  const [selected, setSelected] = useState<Action | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const favourite = useScanFavourites((s) => s.items.some((f) => f.id === question.id));
  const toggleFavourite = useScanFavourites((s) => s.toggle);
  const started = useRef(false);

  // A different question starts a fresh conversation.
  useEffect(() => {
    setTurns([]);
    setRelated(null);
    setPractising(false);
    setSelected(null);
    started.current = false;
  }, [question.id]);

  const ask = async (mode: AskMode, options: { step?: number; text?: string } = {}) => {
    // `busy` is state, so two quick taps can both see it false; the ref is set at once, so one request goes out.
    if (busy || asking.current) return;
    asking.current = true;
    const shown = mode === 'ask' ? options.text! : mode === 'check' ? `My answer:\n${options.text}` : mode === 'hint' && (options.step ?? 1) > 1 ? 'Another hint, please' : ASKED[mode];
    const history = turns.filter((t) => !t.failed).map((t) => ({ role: t.role, content: t.content }));
    setTurns((t) => [...t, { role: 'user', content: shown, mode, step: options.step }]);
    setBusy(true);
    try {
      const reply = await smartScanApi.ask(path, question.id, {
        mode,
        step: options.step,
        ...(mode === 'ask' ? { message: options.text, history } : {}),
        ...(mode === 'check' ? { answer: options.text } : {}),
      });
      setTurns((t) => [...t, { role: 'assistant', content: reply, mode, step: options.step }]);
    } catch (error) {
      setTurns((t) => [...t, { role: 'assistant', content: error instanceof SmartScanError ? error.message : 'Something went wrong. Please try again.', mode, failed: true }]);
    } finally {
      asking.current = false;
      setBusy(false);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80);
    }
  };

  const loadRelated = async () => {
    setRelated('loading');
    try {
      setRelated(await smartScanApi.related(path, question.id));
    } catch {
      setRelated('error');
    }
  };

  const run = (action: Action) => {
    setSelected(action);
    if (action === 'favourite') {
      toggleFavourite({ id: question.id, paperId: paper.id, paperTitle: paper.title, number: question.number, text: question.text });
      return;
    }
    if (action === 'related') {
      void loadRelated();
      return;
    }
    if (action === 'practise') {
      setPractising(true);
      return;
    }
    setPractising(false);
    void ask(action, action === 'hint' ? { step: 1 } : {});
  };

  useEffect(() => {
    if (initial && !started.current) {
      started.current = true;
      run(initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial, question.id]);

  const send = () => {
    const text = draft.trim();
    if (!text || busy) return;
    setDraft('');
    if (practising) {
      setPractising(false);
      void ask('check', { text });
    } else {
      void ask('ask', { text });
    }
  };

  const lastHint = [...turns].reverse().find((t) => t.role === 'assistant' && t.mode === 'hint' && !t.failed);

  return (
    <View className="flex-1">
      <ScrollView ref={scroll} contentContainerClassName="gap-3 px-4 pb-4 pt-1" keyboardShouldPersistTaps="handled">
        <Pressable
          accessibilityRole={onChangeQuestion ? 'button' : 'none'}
          accessibilityLabel={onChangeQuestion ? `${questionTitle(question)}. Choose another question` : undefined}
          onPress={onChangeQuestion}
          disabled={!onChangeQuestion}
          className="gap-1 rounded-2xl border border-outline-variant bg-surface-container-lowest px-3.5 py-3"
          style={{ borderLeftWidth: 4, borderLeftColor: colors['primary-container'] }}
        >
          <View className="flex-row items-center gap-1.5">
            <Icon name="format_quote" size={16} color={colors.primary} />
            <Text variant="label-md" weight="900" className="flex-1 text-primary">
              {questionTitle(question)} · {marksLabel(question.marks)}
            </Text>
            {onChangeQuestion ? (
              <>
                <Text variant="label-md" className="text-on-surface-variant">
                  Change
                </Text>
                <Icon name="expand_more" size={18} color={colors['on-surface-variant']} />
              </>
            ) : null}
          </View>
          <Text variant="body-sm" className="text-on-surface" numberOfLines={3}>
            {[question.text, ...question.parts.map((p) => `(${p.label}) ${p.text}`)].join(' ')}
          </Text>
        </Pressable>
        <View className="flex-row items-center gap-1.5">
          <Icon name="lock" size={16} color={colors['on-surface-variant']} />
          <Text variant="body-sm" className="flex-1 text-on-surface-variant">
            Ollie only sees this question{question.assets.length ? ' (not its diagram)' : ''} and its marks.
          </Text>
        </View>

        <View className="flex-row flex-wrap" style={{ marginHorizontal: -4 }}>
          {ACTIONS.map((a) => {
            const on = a.id === 'favourite' ? favourite : selected === a.id && (a.id === 'related' || a.id === 'practise' ? true : busy || turns.length > 0);
            return (
              <View key={a.id} style={{ width: '25%', padding: 4 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={a.id === 'favourite' ? (favourite ? 'Remove from favourites' : 'Add to favourites') : a.label}
                  accessibilityState={{ selected: on, disabled: busy && a.id !== 'favourite' }}
                  disabled={busy && a.id !== 'favourite' && a.id !== 'related'}
                  onPress={() => run(a.id)}
                  className="min-h-[72px] items-center justify-center gap-1 rounded-2xl"
                  style={{ backgroundColor: on ? colors['tertiary-fixed'] : colors['surface-container-lowest'], borderWidth: on ? 2 : 1, borderColor: on ? colors.tertiary : colors['outline-variant'] }}
                >
                  <Icon name={a.id === 'favourite' && favourite ? 'star_rate' : a.icon} size={22} color={colors.tertiary} />
                  <Text variant="label-md" weight="900" className="text-center text-on-surface">
                    {a.id === 'favourite' && favourite ? 'Saved' : a.label}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>

        {related !== null ? (
          <SwapIn className="gap-2">
            <Text variant="label-md" weight="900" className="tracking-widest text-on-surface-variant">
              RELATED QUESTIONS FROM OTHER PAPERS
            </Text>
            {related === 'loading' ? <ActivityIndicator color={colors.primary} /> : null}
            {related === 'error' ? (
              <Text variant="body-sm" className="text-error">
                Related questions could not be loaded. Check your connection.
              </Text>
            ) : null}
            {Array.isArray(related) && !related.length ? (
              <Text variant="body-sm" className="text-on-surface-variant">
                No close match in other scanned papers yet. More appear as more papers are scanned.
              </Text>
            ) : null}
            {Array.isArray(related)
              ? related.map((h) => (
                  <Pressable
                    key={h.question.id}
                    accessibilityRole="button"
                    onPress={() => router.push({ pathname: '/smartscan-question', params: { id: String(h.question.id) } })}
                    className="gap-1 rounded-2xl border border-outline-variant bg-surface-container-lowest p-3"
                  >
                    <Text variant="label-md" weight="900" className="text-on-surface-variant">
                      {h.paper.year ?? ''} · {h.paper.title} · {questionTitle(h.question)}
                    </Text>
                    <Text variant="body-sm" className="text-on-surface" numberOfLines={3}>
                      {h.question.text}
                    </Text>
                  </Pressable>
                ))
              : null}
          </SwapIn>
        ) : null}

        {turns.map((t, i) =>
          t.role === 'user' ? (
            <View key={i} className="flex-row justify-end">
              <View className="max-w-[80%] rounded-[18px] rounded-br-[4px] bg-primary-container px-3.5 py-2.5">
                <Text variant="body-md" weight="700" style={{ color: '#ffffff' }}>
                  {t.content}
                </Text>
              </View>
            </View>
          ) : (
            <SwapIn key={i} className="flex-row items-start gap-2">
              <Image source={images.tutorAvatar} style={{ width: 36, height: 36, borderRadius: 18 }} contentFit="cover" />
              <View className="flex-1 gap-2 rounded-[18px] rounded-tl-[4px] border border-outline-variant bg-surface-container-lowest px-3.5 py-3">
                {t.mode === 'hint' && !t.failed ? (
                  <View className="flex-row items-center gap-1">
                    <Icon name="lightbulb" size={16} color={colors.tertiary} />
                    <Text variant="label-md" weight="900" style={{ color: colors.tertiary }}>
                      Hint {t.step ?? 1} of 3
                    </Text>
                  </View>
                ) : null}
                <MathText text={t.content} math={t.content.includes('$')} variant="body-md" color={t.failed ? colors.error : colors['on-surface']} />
                {t === lastHint && i === turns.length - 1 ? (
                  <View className="flex-row gap-2">
                    {(t.step ?? 1) < 3 ? (
                      <Pressable accessibilityRole="button" onPress={() => void ask('hint', { step: (t.step ?? 1) + 1 })} className="h-11 flex-1 items-center justify-center rounded-xl bg-surface-container">
                        <Text variant="label-md" weight="900" className="text-primary">
                          Next hint
                        </Text>
                      </Pressable>
                    ) : null}
                    <Pressable accessibilityRole="button" onPress={() => void ask('solve')} className="h-11 flex-1 items-center justify-center rounded-xl bg-surface-container">
                      <Text variant="label-md" weight="900" className="text-primary">
                        Show the answer
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
                {!t.failed ? (
                  <Text variant="body-sm" className="text-on-surface-variant">
                    AI help can be wrong. The marking scheme is the final word.
                  </Text>
                ) : null}
              </View>
            </SwapIn>
          ),
        )}
        {busy ? (
          <View className="flex-row items-center gap-2" accessibilityLiveRegion="polite">
            <AnimatedOllie move="answering" height={52} />
            <Text variant="body-sm" className="text-on-surface-variant">
              Ollie is working on it…
            </Text>
          </View>
        ) : null}
      </ScrollView>

      <View className="border-t border-surface-container-high bg-surface px-4 pb-3 pt-2">
        {practising ? (
          <Text variant="label-md" weight="800" className="mb-1.5 text-tertiary">
            Write your answer. Ollie marks it against the question.
          </Text>
        ) : null}
        <View className="flex-row items-end gap-2 rounded-[18px] border border-outline-variant bg-surface-container-lowest py-1.5 pl-3.5 pr-1.5">
          <TextInput
            maxFontSizeMultiplier={FONT_SCALE_CAP.input}
            value={draft}
            onChangeText={(v) => setDraft(v.slice(0, 3000))}
            placeholder={practising ? 'Your answer' : 'Ask about this question'}
            placeholderTextColor={colors.outline}
            multiline={practising}
            onSubmitEditing={practising ? undefined : send}
            returnKeyType={practising ? 'default' : 'send'}
            className="flex-1 text-on-surface"
            style={{ fontSize: 15, minHeight: 44, maxHeight: 160, paddingTop: 12, paddingBottom: 10 }}
            accessibilityLabel={practising ? 'Your answer' : 'Ask about this question'}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={practising ? 'Send my answer' : 'Send'}
            accessibilityState={{ disabled: !draft.trim() || busy }}
            disabled={!draft.trim() || busy}
            onPress={send}
            className="h-11 w-11 items-center justify-center rounded-xl"
            style={{ backgroundColor: draft.trim() && !busy ? colors['primary-container'] : colors['surface-container-high'] }}
          >
            <Icon name="arrow_upward" size={22} color={draft.trim() && !busy ? '#ffffff' : colors.outline} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}
