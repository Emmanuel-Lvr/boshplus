import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { OpenAccessPill } from '@/components/edu/cards';
import { Empty, ExploreScreen, Fact, SourceLine, openLink } from '@/components/edu/parts';
import { Btn, Col, IconBtn, KCard, Note, Sect, T, kp } from '@/components/kit';
import { parsePaper } from '@/edu/links';
import { isPaperSaved, useEduStore } from '@/edu/store';
import type { SourceCredit } from '@/edu/types';

const CREDIT: Record<string, SourceCredit> = {
  openalex: { name: 'OpenAlex', url: 'https://openalex.org', licence: 'CC0 data' },
  crossref: { name: 'Crossref', url: 'https://www.crossref.org', licence: 'Open metadata' },
  arxiv: { name: 'arXiv', url: 'https://arxiv.org', licence: 'Metadata: CC0. Each paper has its own licence' },
};

/** One research paper: who wrote it, where and when, its abstract, and whether its source says it is free to read. */
export default function PaperScreen() {
  const p = kp();
  const params = useLocalSearchParams<{ paper?: string }>();
  const paper = parsePaper(params.paper);
  const saved = useEduStore((s) => s.papers);
  const togglePaper = useEduStore((s) => s.togglePaper);

  if (!paper) {
    return (
      <ExploreScreen title="Paper">
        <Empty icon="description" title="This paper could not be opened" body="Go back and choose it from the list again." />
      </ExploreScreen>
    );
  }
  const isSaved = isPaperSaved(saved, paper);
  const facts: [string, string][] = [];
  if (paper.year) facts.push(['Published', String(paper.year)]);
  if (paper.venue) facts.push(['Published in', paper.venue]);
  if (paper.doi) facts.push(['DOI', paper.doi]);
  if (paper.citations !== null) facts.push(['Cited by', `${paper.citations} other ${paper.citations === 1 ? 'paper' : 'papers'}`]);

  return (
    <ExploreScreen title="Paper" right={<IconBtn icon={isSaved ? 'bookmark_added' : 'bookmark_add'} label={isSaved ? 'Remove from saved papers' : 'Save this paper'} color={isSaved ? p.primary : undefined} onPress={() => togglePaper(paper)} />}>
      <Col gap={8}>
        <T k="h2" accessibilityRole="header" selectable>
          {paper.title}
        </T>
        <T k="b" color={p.sub} selectable>
          {paper.authors.join(', ') || 'Unknown authors'}
        </T>
        <View style={{ flexDirection: 'row' }}>
          <OpenAccessPill paper={paper} />
        </View>
      </Col>

      {facts.length > 0 ? (
        <KCard tight flat>
          {facts.map(([label, value], i) => (
            <Fact key={label} label={label} value={value} last={i === facts.length - 1} />
          ))}
        </KCard>
      ) : null}

      {paper.freeUrl ? <Btn icon="lock_open" label="Read the free copy" onPress={() => openLink(paper.freeUrl)} /> : null}
      <Btn tone="soft" trailingIcon="open_in_new" label={paper.doi ? "Open the publisher’s page" : 'Open the paper page'} onPress={() => openLink(paper.url)} />
      {paper.openAccess === false ? <Note icon="lock">The source does not list a free copy. The publisher may ask for payment or a library login to read the full paper.</Note> : null}
      {paper.openAccess === null && !paper.freeUrl ? <Note icon="help">This source does not say whether the paper is free to read. Check on the publisher’s page.</Note> : null}
      {paper.source === 'arxiv' ? <Note icon="science">This is a preprint: it may not have been checked by other scientists yet.</Note> : null}

      <Col gap={8}>
        <Sect title="Abstract" />
        {paper.abstract ? (
          <T k="b" selectable>
            {paper.abstract}
          </T>
        ) : (
          <T k="b" color={p.sub}>
            This source does not share the abstract. Open the paper page to read it.
          </T>
        )}
      </Col>
      <SourceLine source={CREDIT[paper.source]} />
    </ExploreScreen>
  );
}
