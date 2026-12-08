import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { BlockSkeleton, ChipRow, Empty, ExploreScreen, Problem, SourceLine } from '@/components/edu/parts';
import { Btn, Chip, Col, KCard, KPill, Row, SearchBox, Sect, T, kp } from '@/components/kit';
import { pronounce, stopPronouncing } from '@/edu/pronounce';
import type { WordEntry } from '@/edu/types';
import { useDebounced, useEdu } from '@/edu/useEdu';

type Lang = 'en' | 'fr';
const STARTERS: Record<Lang, string[]> = { en: ['resilient', 'photosynthesis', 'democracy', 'evaluate', 'hypothesis'], fr: ['courage', 'savoir', 'république', 'apprendre', 'forêt'] };

const isWord = (text: string) => /^[\p{L}][\p{L}' -]{0,58}$/u.test(text);

function WordList({ title, words, onPick }: { title: string; words: string[]; onPick: (word: string) => void }) {
  if (words.length === 0) return null;
  return (
    <Col gap={8}>
      <Sect title={title} />
      <Row gap={8} wrap>
        {words.map((word) => (
          <Chip key={word} label={word} onPress={() => onPick(word)} />
        ))}
      </Row>
    </Col>
  );
}

/** Dictionary: meanings, pronunciation and examples in English or French, with synonyms, antonyms and related words. */
export default function DictionaryScreen() {
  const p = kp();
  const [text, setText] = useState('');
  const [lang, setLang] = useState<Lang>('en');
  const typed = useDebounced(text.trim().toLowerCase(), 600);
  const word = isWord(typed) ? typed : '';

  const entry = useEdu<WordEntry>(word ? (lang === 'en' ? 'dictionary.define' : 'wiktionary.define') : null, lang === 'en' ? { word } : { word, lang });
  const found = entry.status === 'ready' && !!entry.data;
  const missing = entry.status === 'error' && entry.error?.code === 'not_found';
  // Datamuse knows English words only, so the extra lists are offered for English.
  const english = lang === 'en' && !!word;
  const synonyms = useEdu<string[]>(english && found ? 'datamuse.words' : null, { word, rel: 'synonyms' });
  const antonyms = useEdu<string[]>(english && found ? 'datamuse.words' : null, { word, rel: 'antonyms' });
  const related = useEdu<string[]>(english && found ? 'datamuse.words' : null, { word, rel: 'related' });
  const suggest = useEdu<string[]>(english && missing ? 'datamuse.suggest' : null, { word });

  useEffect(() => stopPronouncing, []);

  const own = (kind: 'synonyms' | 'antonyms') => [...new Set((entry.data?.meanings ?? []).flatMap((m) => m[kind]))];
  const merged = (kind: 'synonyms' | 'antonyms', extra: string[] | null) => [...new Set([...own(kind), ...(extra ?? [])])].filter((w) => w !== word).slice(0, 16);

  return (
    <ExploreScreen title="Dictionary">
      <SearchBox placeholder={lang === 'fr' ? 'Tapez un mot' : 'Type a word'} value={text} onChangeText={setText} autoCorrect={false} autoCapitalize="none" returnKeyType="search" />
      <ChipRow
        label="Language of the word"
        value={lang}
        onChange={setLang}
        items={[
          { key: 'en', label: 'English' },
          { key: 'fr', label: 'Français' },
        ]}
      />

      {!typed ? (
        <Col gap={10}>
          <T k="tag" color={p.sub}>
            Try one of these
          </T>
          <Row gap={8} wrap>
            {STARTERS[lang].map((starter) => (
              <Chip key={starter} label={starter} onPress={() => setText(starter)} />
            ))}
          </Row>
        </Col>
      ) : null}
      {typed && !word ? <Empty icon="spellcheck" title="Type one word" body="Use letters only. Look up one word or a short phrase at a time." /> : null}
      {entry.status === 'loading' ? <BlockSkeleton lines={6} /> : null}
      {entry.status === 'error' && entry.error && !missing ? <Problem error={entry.error} onRetry={entry.reload} /> : null}
      {missing ? (
        <Empty icon="search_off" title={`No entry for “${word}”`} body={lang === 'fr' ? 'Check the spelling and the accents.' : 'Check the spelling.'}>
          {suggest.data && suggest.data.length > 0 ? (
            <Col gap={8} center>
              <T k="tag" color={p.sub}>
                Did you mean
              </T>
              <Row gap={8} wrap center>
                {suggest.data.map((s) => (
                  <Chip key={s} label={s} onPress={() => setText(s)} />
                ))}
              </Row>
            </Col>
          ) : null}
        </Empty>
      ) : null}

      {found && entry.data ? (
        <>
          <KCard flat>
            <Row gap={12} between>
              <Col gap={2} f1>
                <T k="h1" accessibilityRole="header">
                  {entry.data.word}
                </T>
                {entry.data.phonetic ? (
                  <T k="blg" color={p.sub} accessibilityLabel={`Phonetic spelling: ${entry.data.phonetic}`}>
                    {entry.data.phonetic}
                  </T>
                ) : null}
              </Col>
              <Btn sm tone="soft" icon="volume_up" label="Listen" accessibilityLabel={`Listen to ${entry.data.word}`} onPress={() => pronounce(entry.data?.word ?? word, lang, entry.data?.audio ?? null)} />
            </Row>
            {!entry.data.audio ? (
              <T k="sm" size={12} lh={16} color={p.mute} style={{ marginTop: 8 }}>
                No recording from the source: your phone’s voice reads the word.
              </T>
            ) : null}
          </KCard>

          {entry.data.meanings.map((meaning, m) => (
            <KCard key={`${meaning.partOfSpeech}-${m}`} flat style={{ gap: 10 }}>
              {meaning.partOfSpeech ? (
                <View style={{ flexDirection: 'row' }}>
                  <KPill label={meaning.partOfSpeech} tone="rose" upper />
                </View>
              ) : null}
              {meaning.senses.map((sense, i) => (
                <Row key={i} gap={10} top>
                  <T k="b" w="800" color={p.primary} style={{ width: 22 }}>
                    {i + 1}.
                  </T>
                  <Col gap={4} f1>
                    <T k="b" selectable>
                      {sense.definition}
                    </T>
                    {sense.example ? (
                      <T k="sm" color={p.sub} style={{ fontStyle: 'italic' }} selectable>
                        “{sense.example}”
                      </T>
                    ) : null}
                  </Col>
                </Row>
              ))}
            </KCard>
          ))}

          <WordList title="Synonyms" words={merged('synonyms', synonyms.data)} onPick={setText} />
          <WordList title="Antonyms" words={merged('antonyms', antonyms.data)} onPick={setText} />
          {english ? <WordList title="Related words" words={(related.data ?? []).filter((w) => w !== word).slice(0, 12)} onPick={setText} /> : null}
          <SourceLine source={entry.source} note={entry.data.licence && entry.data.licence !== entry.source?.licence ? entry.data.licence : undefined} />
          {english && (synonyms.data?.length || antonyms.data?.length || related.data?.length) ? <SourceLine source={synonyms.source ?? related.source ?? antonyms.source} note="word lists" /> : null}
        </>
      ) : null}
    </ExploreScreen>
  );
}
