import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';

import type { AcademicPath } from '@/academic/types';
import { images } from '@/assets';
import { AnimatedOllie } from '@/components/ollie/AnimatedOllie';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { SwapIn } from '@/components/ui/motion';
import { Bubble, Btn, Col, Field, K, KCard, KPill, Ms, Row, T, kp, type Tone } from '@/components/kit';
import { useScanFavourites } from '@/smartscan/favourites';
import { questionTitle, smartScanApi, SmartScanError, type AskMode, type ScanPaper, type ScanQuestion, type SearchHit } from '@/smartscan/api';

import { MathText } from './MathText';
import { marksLabel } from './ScanParts';

type Action = 'explain' | 'solve' | 'hint' | 'breakdown' | 'similar' | 'related' | 'favourite' | 'practise';

const ACTIONS: { id: Action; label: string; icon: string; art: ArtName; tone: Tone; sub: string }[] = [
  { id: 'hint', label: 'Hint', icon: 'lightbulb', art: 'ui-hint', tone: 'gold', sub: 'A nudge, not the answer.' },
  { id: 'explain', label: 'Explain', icon: 'menu_book', art: 'icon-explain', tone: 'violet', sub: 'The idea behind it.' },
  { id: 'breakdown', label: 'Break down', icon: 'account_tree', art: 'ask-breakdown', tone: 'blue', sub: 'Small steps to follow.' },
  { id: 'solve', label: 'Solve', icon: 'task_alt', art: 'ask-solve', tone: 'mint', sub: 'The full working.' },
  { id: 'similar', label: 'Similar', icon: 'content_copy', art: 'ask-similar', tone: 'cyan', sub: 'New ones to practise.' },
  { id: 'related', label: 'Related', icon: 'hub', art: 'ask-related', tone: 'teal', sub: 'From other papers.' },
  { id: 'practise', label: 'Practise', icon: 'edit_note', art: 'ask-practise', tone: 'orange', sub: 'Ollie marks your answer.' },
  { id: 'favourite', label: 'Favourite', icon: 'star', art: 'ui-star', tone: 'pink', sub: 'Keep it for later.' },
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

  const p = kp();
  const canSend = !!draft.trim() && !busy;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={scroll} contentContainerStyle={{ gap: 14, paddingHorizontal: 16, paddingBottom: 16, paddingTop: 4 }} keyboardShouldPersistTaps="handled">
        <KCard
          onPress={onChangeQuestion}
          accessibilityRole={onChangeQuestion ? 'button' : undefined}
          accessibilityLabel={onChangeQuestion ? `${questionTitle(question)}. Choose another question` : undefined}
          style={{ gap: 8 }}
        >
          <Row gap={6}>
            <KPill tone="violet" icon="format_quote" label={`${questionTitle(question)} · ${marksLabel(question.marks)}`} />
            <View style={{ flex: 1 }} />
            {onChangeQuestion ? (
              <Row gap={2}>
                <T k="lbl" color={p.sub}>
                  Change
                </T>
                <Ms name="expand_more" size={18} color={p.sub} />
              </Row>
            ) : null}
          </Row>
          <T w="700" numberOfLines={4}>
            {[question.text, ...question.parts.map((part) => `(${part.label}) ${part.text}`)].join(' ')}
          </T>
        </KCard>

        <Row gap={10}>
          <Image source={images.tutorAvatar} style={{ width: 32, height: 32, borderRadius: 16 }} contentFit="cover" />
          <Col f1>
            <T k="tag" color={p.violetInk}>
              Work on this question
            </T>
            <T k="sm" color={p.sub}>
              Ollie only sees this question{question.assets.length ? ' (not its diagram)' : ''} and its marks.
            </T>
          </Col>
        </Row>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 }}>
          {ACTIONS.map((a) => {
            const on = a.id === 'favourite' ? favourite : selected === a.id && (a.id === 'related' || a.id === 'practise' ? true : busy || turns.length > 0);
            const off = busy && a.id !== 'favourite' && a.id !== 'related';
            return (
              <View key={a.id} style={{ width: '50%', padding: 5 }}>
                <KCard
                  tight
                  sel={on}
                  onPress={off ? undefined : () => run(a.id)}
                  accessibilityRole="button"
                  accessibilityLabel={a.id === 'favourite' ? (favourite ? 'Remove from favourites' : 'Add to favourites') : a.label}
                  accessibilityState={{ selected: on, disabled: busy && a.id !== 'favourite' }}
                  style={{ gap: 6, opacity: off ? 0.55 : 1 }}
                >
                  <ArtIcon name={a.art} size={40} style={a.id === 'favourite' && !favourite ? { opacity: 0.55 } : undefined} />
                  <T w="800">{a.id === 'favourite' && favourite ? 'Saved' : a.label}</T>
                  <T k="sm" color={p.sub}>
                    {a.sub}
                  </T>
                </KCard>
              </View>
            );
          })}
        </View>

        {related !== null ? (
          <SwapIn style={{ gap: 8 }}>
            <T k="tag" color={p.sub}>
              RELATED QUESTIONS FROM OTHER PAPERS
            </T>
            {related === 'loading' ? <ActivityIndicator color={p.primary} /> : null}
            {related === 'error' ? (
              <T k="sm" color={K.rose}>
                Related questions could not be loaded. Check your connection.
              </T>
            ) : null}
            {Array.isArray(related) && !related.length ? (
              <T k="sm" color={p.sub}>
                No close match in other scanned papers yet. More appear as more papers are scanned.
              </T>
            ) : null}
            {Array.isArray(related)
              ? related.map((h) => (
                  <KCard key={h.question.id} tight onPress={() => router.push({ pathname: '/smartscan-question', params: { id: String(h.question.id) } })} accessibilityRole="button" style={{ gap: 4 }}>
                    <T k="lbl" color={p.sub}>
                      {h.paper.year ?? ''} · {h.paper.title} · {questionTitle(h.question)}
                    </T>
                    <T k="sm" numberOfLines={3}>
                      {h.question.text}
                    </T>
                  </KCard>
                ))
              : null}
          </SwapIn>
        ) : null}

        {turns.map((t, i) =>
          t.role === 'user' ? (
            <Bubble key={i} me style={{ alignSelf: 'flex-end', maxWidth: '80%' }}>
              {t.content}
            </Bubble>
          ) : (
            <SwapIn key={i}>
              <KCard bg={t.failed ? p.roseBg : p.violetBg} borderColor={t.failed ? K.rose : K.violet} lipColor={t.failed ? K.rose : K.violet} style={{ gap: 10 }}>
                <Row gap={8}>
                  <Image source={images.tutorAvatar} style={{ width: 32, height: 32, borderRadius: 16 }} contentFit="cover" />
                  <T k="tag" color={t.failed ? p.roseInk : p.violetInk} style={{ flex: 1 }}>
                    {t.mode === 'hint' && !t.failed ? 'Ollie’s hint' : 'Ollie'}
                  </T>
                  {t.mode === 'hint' && !t.failed ? <KPill tone="gold" label={`Hint ${t.step ?? 1} of 3`} /> : null}
                </Row>
                <MathText text={t.content} math={t.content.includes('$')} variant="body-md" color={t.failed ? p.roseInk : p.text} />
                {t === lastHint && i === turns.length - 1 ? (
                  <Row gap={8}>
                    {(t.step ?? 1) < 3 ? <Btn sm flex tone="soft" label="Next hint" onPress={() => void ask('hint', { step: (t.step ?? 1) + 1 })} /> : null}
                    <Btn sm flex tone="soft" label="Show the answer" onPress={() => void ask('solve')} />
                  </Row>
                ) : null}
                {!t.failed ? (
                  <T k="sm" color={p.sub}>
                    AI help can be wrong. The marking scheme is the final word.
                  </T>
                ) : null}
              </KCard>
            </SwapIn>
          ),
        )}
        {busy ? (
          <View accessibilityLiveRegion="polite">
            <KCard tight>
              <Row gap={10}>
                <AnimatedOllie move="answering" height={40} />
                <T w="800" color={p.violetInk} style={{ flex: 1 }}>
                  Ollie is working on it…
                </T>
              </Row>
            </KCard>
          </View>
        ) : null}
      </ScrollView>

      <View style={{ borderTopWidth: 1.5, borderTopColor: p.line, backgroundColor: p.bg, paddingHorizontal: 16, paddingBottom: 12, paddingTop: 8, gap: 6 }}>
        {practising ? (
          <T k="lbl" color={p.violetInk}>
            Write your answer. Ollie marks it against the question.
          </T>
        ) : null}
        <Row gap={8} style={{ alignItems: 'flex-end' }}>
          <Field
            value={draft}
            onChangeText={(v) => setDraft(v.slice(0, 3000))}
            placeholder={practising ? 'Your answer' : 'Ask about this question'}
            multiline={practising}
            onSubmitEditing={practising ? undefined : send}
            returnKeyType={practising ? 'default' : 'send'}
            style={{ flex: 1, minHeight: 48, maxHeight: 160 }}
            accessibilityLabel={practising ? 'Your answer' : 'Ask about this question'}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={practising ? 'Send my answer' : 'Send'}
            accessibilityState={{ disabled: !canSend }}
            disabled={!canSend}
            onPress={send}
            style={{ width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: canSend ? K.violet : p.track, boxShadow: canSend ? '0 3px 0 0 #5b32c9' : undefined }}
          >
            <Ms name="send" fill color={canSend ? '#ffffff' : p.mute} />
          </Pressable>
        </Row>
      </View>
    </View>
  );
}
