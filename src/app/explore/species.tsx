import { useLocalSearchParams, useRouter } from 'expo-router';

import { BlockSkeleton, Empty, ExploreScreen, Fact, Problem, SourceLine, openLink, shortNumber } from '@/components/edu/parts';
import { Btn, Col, Grid, KCard, Note, Sect, T, kp } from '@/components/kit';
import type { Species } from '@/edu/types';
import { useEdu } from '@/edu/useEdu';

/** One animal, plant or fungus: its names, where it sits in the tree of life, and how often it has been recorded. */
export default function SpeciesScreen() {
  const router = useRouter();
  const p = kp();
  const params = useLocalSearchParams<{ key?: string }>();
  const key = typeof params.key === 'string' && /^\d{1,9}$/.test(params.key) ? Number(params.key) : 0;
  const species = useEdu<Species>(key ? 'gbif.species' : null, { key });
  const data = species.data;

  if (!key) {
    return (
      <ExploreScreen title="Species">
        <Empty icon="eco" title="This page could not be opened" body="Go back and choose it from the list again." />
      </ExploreScreen>
    );
  }
  const tree: [string, string][] = data ? ([['Kingdom', data.kingdom], ['Phylum', data.phylum], ['Class', data.className], ['Order', data.order], ['Family', data.family]] as [string, string][]).filter(([, value]) => !!value) : [];
  const title = data ? data.commonName || data.scientificName : 'Species';

  return (
    <ExploreScreen title="Species">
      {species.status === 'loading' ? <BlockSkeleton lines={7} /> : null}
      {species.status === 'error' && species.error ? <Problem error={species.error} onRetry={species.reload} /> : null}
      {data ? (
        <>
          <Col gap={4}>
            <T k="h1" accessibilityRole="header">
              {title}
            </T>
            <T k="blg" color={p.sub} style={{ fontStyle: 'italic' }}>
              {data.scientificName}
            </T>
            <T k="sm" color={p.mute}>
              {[data.rank.toLowerCase(), data.status.toLowerCase()].filter(Boolean).join(' · ')}
            </T>
          </Col>

          {data.records ? (
            <Col gap={8}>
              <Sect title="Sightings shared by scientists" />
              <Grid cols={2}>
                <KCard tight flat style={{ alignItems: 'center' }}>
                  <T k="h2">{data.records.cameroon === null ? '–' : shortNumber(data.records.cameroon)}</T>
                  <T k="tag" color={p.sub}>
                    In Cameroon
                  </T>
                </KCard>
                <KCard tight flat style={{ alignItems: 'center' }}>
                  <T k="h2">{data.records.world === null ? '–' : shortNumber(data.records.world)}</T>
                  <T k="tag" color={p.sub}>
                    Worldwide
                  </T>
                </KCard>
              </Grid>
              <Note icon="info">These count records sent to GBIF (museum specimens and field sightings). Zero does not prove the species is absent: it may simply not have been recorded.</Note>
            </Col>
          ) : null}

          {tree.length > 0 ? (
            <Col gap={8}>
              <Sect title="Classification" />
              <KCard tight flat>
                {tree.map(([label, value], i) => (
                  <Fact key={label} label={label} value={value} last={i === tree.length - 1} />
                ))}
              </KCard>
            </Col>
          ) : null}

          <Btn tone="soft" icon="travel_explore" label={`Read about ${title}`} onPress={() => router.push({ pathname: '/explore/article', params: { title: data.commonName || data.scientificName.split(' ').slice(0, 2).join(' '), lang: 'en' } } as never)} />
          <Btn tone="soft" trailingIcon="open_in_new" label="See maps and photos on GBIF" onPress={() => openLink(data.url)} />
          <SourceLine source={species.source} />
        </>
      ) : null}
    </ExploreScreen>
  );
}
