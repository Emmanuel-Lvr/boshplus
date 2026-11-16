import { useRouter } from 'expo-router';
import { useState } from 'react';

import { PaperCard } from '@/components/edu/cards';
import { ChipRow, Empty, ExploreScreen, ListSkeleton, Problem, SourceLine, shortNumber } from '@/components/edu/parts';
import { Btn, Col, Note, Row, SearchBox, Seg, T, Toggle, kp } from '@/components/kit';
import { asDoi } from '@/edu/links';
import { isPaperSaved, useEduStore } from '@/edu/store';
import type { Paper } from '@/edu/types';
import { useDebounced, useEdu, useEduPages } from '@/edu/useEdu';

type Tab = 'search' | 'saved';
type Source = 'openAlex' | 'crossref' | 'arxiv';
type By = 'all' | 'title' | 'author';
type Since = 'any' | '5' | '10';

const SOURCE_HELP: Record<Source, string> = {
  openAlex: 'OpenAlex covers research in every subject and says which papers are open access.',
  crossref: 'Crossref is the register of DOIs: best for finding one exact published paper.',
  arxiv: 'arXiv holds free preprints in physics, maths and computer science. Preprints are not yet checked by other scientists.',
};

/** Research Centre: search research papers by topic, title or author, or look one up by its DOI. */
export default function ResearchScreen() {
  const router = useRouter();
  const p = kp();
  const [tab, setTab] = useState<Tab>('search');
  const [source, setSource] = useState<Source>('openAlex');
  const [text, setText] = useState('');
  const [by, setBy] = useState<By>('all');
  const [since, setSince] = useState<Since>('any');
  const [openOnly, setOpenOnly] = useState(false);
  const query = useDebounced(text.trim(), 550);
  const saved = useEduStore((s) => s.papers);
  const togglePaper = useEduStore((s) => s.togglePaper);

  const doi = asDoi(query);
  const searching = tab === 'search' && !doi && query.length >= 3;
  const thisYear = new Date().getFullYear();
  const from = since === 'any' ? undefined : thisYear - Number(since);
  const params = source === 'arxiv' ? { q: query, by } : source === 'crossref' ? { q: query, by, from } : { q: query, by, from, oa: openOnly ? '1' : '0' };
  const list = useEduPages<Paper>(searching ? `${source}.search` : null, params);
  const byDoi = useEdu<Paper>(tab === 'search' && doi ? 'crossref.doi' : null, { doi: doi ?? '' });

  const open = (paper: Paper) => router.push({ pathname: '/explore/paper', params: { paper: JSON.stringify(paper) } } as never);
  const card = (paper: Paper) => <PaperCard key={`${paper.source}:${paper.id}`} paper={paper} saved={isPaperSaved(saved, paper)} onPress={() => open(paper)} onSave={() => togglePaper(paper)} />;

  return (
    <ExploreScreen title="Research Centre">
      <Seg
        value={tab}
        onChange={(key) => setTab(key as Tab)}
        items={[
          { key: 'search', label: 'Search' },
          { key: 'saved', label: `Saved${saved.length ? ` (${saved.length})` : ''}` },
        ]}
      />

      {tab === 'saved' ? (
        saved.length === 0 ? (
          <Empty icon="bookmarks" title="No saved papers yet" body="Tap the bookmark on any paper to keep it here. Saved papers stay on this phone." />
        ) : (
          <Col gap={10}>{saved.map(card)}</Col>
        )
      ) : (
        <>
          <SearchBox placeholder="Topic, title, author, or a DOI (10.…)" value={text} onChangeText={setText} autoCorrect={false} autoCapitalize="none" returnKeyType="search" />
          {!doi ? (
            <>
              <ChipRow
                label="Where to search"
                value={source}
                onChange={setSource}
                items={[
                  { key: 'openAlex', label: 'OpenAlex' },
                  { key: 'crossref', label: 'Crossref' },
                  { key: 'arxiv', label: 'arXiv' },
                ]}
              />
              <ChipRow
                label="Search in"
                value={by}
                onChange={setBy}
                items={[
                  { key: 'all', label: 'Everything' },
                  { key: 'title', label: 'Title' },
                  { key: 'author', label: 'Author' },
                ]}
              />
              {source !== 'arxiv' ? (
                <ChipRow
                  label="Published"
                  value={since}
                  onChange={setSince}
                  items={[
                    { key: 'any', label: 'Any year' },
                    { key: '5', label: 'Last 5 years' },
                    { key: '10', label: 'Last 10 years' },
                  ]}
                />
              ) : null}
              {source === 'openAlex' ? (
                <Row between>
                  <T k="b" w="700" style={{ flex: 1 }}>
                    Only open-access papers
                  </T>
                  <Toggle on={openOnly} onChange={setOpenOnly} label="Only papers that are open access" />
                </Row>
              ) : null}
            </>
          ) : null}

          {doi ? (
            <Col gap={10}>
              <T k="tag" color={p.sub}>
                Looking up DOI {doi}
              </T>
              {byDoi.status === 'loading' ? <ListSkeleton rows={1} picture={false} /> : null}
              {byDoi.status === 'error' && byDoi.error ? byDoi.error.code === 'not_found' ? <Empty icon="search_off" title="No paper has this DOI" body="Check each character: a DOI must be typed exactly." /> : <Problem error={byDoi.error} onRetry={byDoi.reload} /> : null}
              {byDoi.status === 'ready' && byDoi.data ? card(byDoi.data) : null}
              {byDoi.status === 'ready' ? <SourceLine source={byDoi.source} /> : null}
            </Col>
          ) : null}

          {!doi && !searching ? <Note icon="biotech">{SOURCE_HELP[source]}</Note> : null}
          {searching && list.status === 'loading' ? <ListSkeleton picture={false} /> : null}
          {searching && list.status === 'error' && list.error ? <Problem error={list.error} onRetry={list.reload} /> : null}
          {searching && list.status === 'ready' && list.items.length === 0 ? <Empty icon="search_off" title="No paper found" body="Try fewer words, or search another source." /> : null}
          {searching && list.status === 'ready' && list.items.length > 0 ? (
            <Col gap={10}>
              {list.total ? (
                <T k="sm" color={p.sub}>
                  {shortNumber(list.total)} {list.total === 1 ? 'paper' : 'papers'} found
                </T>
              ) : null}
              {list.items.map(card)}
              {list.moreFailed ? (
                <T k="sm" center color={p.sub}>
                  The next page could not be loaded.
                </T>
              ) : null}
              {list.hasMore ? <Btn tone="soft" label={list.loadingMore ? 'Loading…' : list.moreFailed ? 'Try again' : 'Show more papers'} disabled={list.loadingMore} onPress={list.loadMore} /> : null}
              <SourceLine source={list.source} />
            </Col>
          ) : null}
        </>
      )}
    </ExploreScreen>
  );
}
