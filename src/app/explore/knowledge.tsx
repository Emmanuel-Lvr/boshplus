import { useRouter } from 'expo-router';
import { useState } from 'react';

import { ChipRow, Empty, ExploreScreen, ListSkeleton, Problem, SourceLine, Thumb } from '@/components/edu/parts';
import { Chip, Col, KCard, Ms, Row, SearchBox, T, kp } from '@/components/kit';
import type { TopicHit } from '@/edu/types';
import { useDebounced, useEdu } from '@/edu/useEdu';

const STARTERS = ['Photosynthesis', 'Mount Cameroon', 'Pythagorean theorem', 'Reunification of Cameroon', 'Periodic table', 'Water cycle', 'Sahel', 'Electric current'];

/** Knowledge Hub: type a topic, get matching Wikipedia articles (English or French); open one to read it. */
export default function KnowledgeScreen() {
  const router = useRouter();
  const p = kp();
  const [text, setText] = useState('');
  const [lang, setLang] = useState<'en' | 'fr'>('en');
  const query = useDebounced(text.trim(), 450);
  const hits = useEdu<TopicHit[]>(query.length >= 2 ? 'wikipedia.search' : null, { q: query, lang });
  const open = (title: string) => router.push({ pathname: '/explore/article', params: { title, lang } } as never);

  return (
    <ExploreScreen title="Knowledge Hub">
      <SearchBox placeholder="Search any topic" value={text} onChangeText={setText} autoCorrect={false} returnKeyType="search" />
      <ChipRow
        label="Language of the articles"
        value={lang}
        onChange={setLang}
        items={[
          { key: 'en', label: 'English' },
          { key: 'fr', label: 'Français' },
        ]}
      />

      {hits.status === 'idle' ? (
        <Col gap={10}>
          <T k="tag" color={p.sub}>
            Try one of these
          </T>
          <Row gap={8} wrap>
            {STARTERS.map((topic) => (
              <Chip key={topic} label={topic} onPress={() => setText(topic)} />
            ))}
          </Row>
        </Col>
      ) : null}
      {hits.status === 'loading' ? <ListSkeleton /> : null}
      {hits.status === 'error' && hits.error ? <Problem error={hits.error} onRetry={hits.reload} /> : null}
      {hits.status === 'ready' && hits.data && hits.data.length === 0 ? <Empty icon="search_off" title="No article found" body="Check the spelling, or try a shorter name for the topic." /> : null}
      {hits.status === 'ready' && hits.data && hits.data.length > 0 ? (
        <Col gap={10}>
          {hits.data.map((hit) => (
            <KCard key={hit.title} tight flat onPress={() => open(hit.title)} accessibilityRole="button" accessibilityLabel={`${hit.title}. ${hit.description}`}>
              <Row gap={12}>
                <Thumb uri={hit.thumb} icon="article" />
                <Col gap={2} f1>
                  <T w="800">{hit.title}</T>
                  {hit.description ? (
                    <T k="sm" color={p.sub} numberOfLines={2}>
                      {hit.description}
                    </T>
                  ) : null}
                </Col>
                <Ms name="chevron_right" size={22} color={p.mute} />
              </Row>
            </KCard>
          ))}
          <SourceLine source={hits.source} />
        </Col>
      ) : null}
    </ExploreScreen>
  );
}
