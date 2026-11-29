import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ChipRow, Empty, ExploreScreen, ListSkeleton, Problem, SourceLine, openLink } from '@/components/edu/parts';
import { Chip, Col, KCard, Ms, Note, Row, SearchBox, Sect, Seg, T, K, kp } from '@/components/kit';
import type { Quake, Species } from '@/edu/types';
import { useDebounced, useEdu } from '@/edu/useEdu';

type Tab = 'quakes' | 'life' | 'earth';
type Area = 'world' | 'africa' | 'cameroon';
type Span = 'day' | 'week' | 'month' | 'year';
type Kingdom = 'any' | 'animals' | 'plants' | 'fungi';

const when = (time: number) => new Date(time).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const strength = (m: number) => (m >= 7 ? 'Major' : m >= 6 ? 'Strong' : m >= 5 ? 'Moderate' : m >= 4 ? 'Light' : 'Minor');
const magnitudeColour = (m: number) => (m >= 6 ? K.rose : m >= 5 ? K.orange : m >= 4 ? K.gold : K.mint);

const EARTH_TOPICS = ['Plate tectonics', 'Volcano', 'Mount Cameroon', 'Lake Nyos disaster', 'Rock cycle', 'Climate change', 'Deforestation', 'Congo Basin', 'Biodiversity', 'Water cycle'];
const RESEARCH_TOPICS = ['Congo Basin deforestation', 'Lake Chad shrinking', 'Cameroon biodiversity', 'climate change Sahel'];

function Quakes() {
  const p = kp();
  const [area, setArea] = useState<Area>('world');
  const [span, setSpan] = useState<Span>('week');
  const [min, setMin] = useState<'3' | '4' | '5' | '6'>('4');
  const quakes = useEdu<Quake[]>('usgs.quakes', { area, span, min });
  return (
    <>
      <ChipRow
        label="Where"
        value={area}
        onChange={setArea}
        items={[
          { key: 'world', label: 'The world' },
          { key: 'africa', label: 'Africa' },
          { key: 'cameroon', label: 'Near Cameroon' },
        ]}
      />
      <ChipRow
        label="When"
        value={span}
        onChange={setSpan}
        items={[
          { key: 'day', label: 'Last day' },
          { key: 'week', label: 'Last week' },
          { key: 'month', label: 'Last month' },
          { key: 'year', label: 'Last year' },
        ]}
      />
      <ChipRow label="Smallest magnitude" value={min} onChange={setMin} items={(['3', '4', '5', '6'] as const).map((key) => ({ key, label: `Magnitude ${key}+` }))} />
      {quakes.status === 'loading' ? <ListSkeleton picture={false} /> : null}
      {quakes.status === 'error' && quakes.error ? <Problem error={quakes.error} onRetry={quakes.reload} /> : null}
      {quakes.status === 'ready' && quakes.data && quakes.data.length === 0 ? <Empty icon="vital_signs" title="No earthquake recorded" body="None this strong in this place and time. Try a longer time or a smaller magnitude." /> : null}
      {quakes.status === 'ready' && quakes.data && quakes.data.length > 0 ? (
        <Col gap={10}>
          <T k="sm" color={p.sub}>
            {quakes.data.length} {quakes.data.length === 1 ? 'earthquake' : 'earthquakes'}, strongest and newest first
          </T>
          {quakes.data.map((quake) => (
            <KCard key={quake.id} tight flat onPress={() => openLink(quake.url)} accessibilityRole="link" accessibilityLabel={`Magnitude ${quake.magnitude.toFixed(1)}, ${strength(quake.magnitude)}. ${quake.place}. ${when(quake.time)}. Opens the USGS page.`}>
              <Row gap={12}>
                <View style={{ width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: magnitudeColour(quake.magnitude) }}>
                  <T k="h3" color="#fff">
                    {quake.magnitude.toFixed(1)}
                  </T>
                </View>
                <Col gap={2} f1>
                  <T k="b" w="800" numberOfLines={2}>
                    {quake.place || 'Place not named'}
                  </T>
                  <T k="sm" color={p.sub}>
                    {strength(quake.magnitude)} · {when(quake.time)}
                    {quake.depthKm !== null ? ` · ${Math.round(quake.depthKm)} km deep` : ''}
                  </T>
                </Col>
                <Ms name="open_in_new" size={18} color={p.mute} />
              </Row>
            </KCard>
          ))}
          <SourceLine source={quakes.source} note="times in your phone’s time zone" />
        </Col>
      ) : null}
    </>
  );
}

function Life() {
  const router = useRouter();
  const p = kp();
  const [text, setText] = useState('');
  const [kingdom, setKingdom] = useState<Kingdom>('any');
  const query = useDebounced(text.trim(), 500);
  const list = useEdu<Species[]>(query.length >= 2 ? 'gbif.search' : null, { q: query, kingdom });
  return (
    <>
      <SearchBox placeholder="An animal or a plant, e.g. gorilla" value={text} onChangeText={setText} autoCorrect={false} returnKeyType="search" />
      <ChipRow
        label="Kind of living thing"
        value={kingdom}
        onChange={setKingdom}
        items={[
          { key: 'any', label: 'Everything' },
          { key: 'animals', label: 'Animals' },
          { key: 'plants', label: 'Plants' },
          { key: 'fungi', label: 'Fungi' },
        ]}
      />
      {list.status === 'idle' ? (
        <Row gap={8} wrap>
          {['Cross River gorilla', 'African elephant', 'Goliath frog', 'Iroko', 'Baobab', 'Grey parrot'].map((name) => (
            <Chip key={name} label={name} onPress={() => setText(name)} />
          ))}
        </Row>
      ) : null}
      {list.status === 'loading' ? <ListSkeleton picture={false} /> : null}
      {list.status === 'error' && list.error ? <Problem error={list.error} onRetry={list.reload} /> : null}
      {list.status === 'ready' && list.data && list.data.length === 0 ? <Empty icon="search_off" title="Nothing found" body="Try the English name or the scientific name." /> : null}
      {list.status === 'ready' && list.data && list.data.length > 0 ? (
        <Col gap={10}>
          {list.data.map((species) => (
            <KCard key={species.key} tight flat onPress={() => router.push({ pathname: '/explore/species', params: { key: String(species.key) } } as never)} accessibilityRole="button" accessibilityLabel={`${species.commonName || species.scientificName}. ${species.scientificName}. ${species.rank}`}>
              <Row gap={12}>
                <Ms name={species.kingdom === 'Plantae' ? 'park' : species.kingdom === 'Fungi' ? 'spa' : 'pets'} size={26} color={p.primary} />
                <Col gap={2} f1>
                  <T w="800">{species.commonName || species.scientificName}</T>
                  <T k="sm" color={p.sub} style={{ fontStyle: 'italic' }} numberOfLines={1}>
                    {species.scientificName}
                  </T>
                  <T k="sm" size={12} lh={16} color={p.mute} numberOfLines={1}>
                    {[species.rank.toLowerCase(), species.family, species.kingdom].filter(Boolean).join(' · ')}
                  </T>
                </Col>
                <Ms name="chevron_right" size={22} color={p.mute} />
              </Row>
            </KCard>
          ))}
          <SourceLine source={list.source} />
        </Col>
      ) : null}
    </>
  );
}

function Earth() {
  const router = useRouter();
  return (
    <>
      <Col gap={8}>
        <Sect title="Geology and the environment" />
        <Row gap={8} wrap>
          {EARTH_TOPICS.map((topic) => (
            <Chip key={topic} label={topic} icon="article" onPress={() => router.push({ pathname: '/explore/article', params: { title: topic, lang: 'en' } } as never)} />
          ))}
        </Row>
      </Col>
      <Col gap={8}>
        <Sect title="Environmental research" />
        <KCard tight flat onPress={() => router.push('/explore/research' as never)} accessibilityRole="button" accessibilityLabel="Search environmental research papers in the Research Centre">
          <Row gap={12}>
            <Ms name="biotech" size={26} color={K.violet} />
            <Col gap={2} f1>
              <T w="800">Search research papers</T>
              <T k="sm" color={kp().sub}>
                Try: {RESEARCH_TOPICS.join(', ')}.
              </T>
            </Col>
            <Ms name="chevron_right" size={22} color={kp().mute} />
          </Row>
        </KCard>
      </Col>
      <Note icon="info">Articles open in the Knowledge Hub (Wikipedia). Papers open in the Research Centre (OpenAlex, Crossref, arXiv).</Note>
    </>
  );
}

/** Science Explorer: recent earthquakes, the world's animals and plants, and doors into geology and environment reading. */
export default function ScienceScreen() {
  const [tab, setTab] = useState<Tab>('quakes');
  return (
    <ExploreScreen title="Science Explorer">
      <Seg
        value={tab}
        onChange={(key) => setTab(key as Tab)}
        items={[
          { key: 'quakes', label: 'Earthquakes' },
          { key: 'life', label: 'Living things' },
          { key: 'earth', label: 'Earth' },
        ]}
      />
      {tab === 'quakes' ? <Quakes /> : null}
      {tab === 'life' ? <Life /> : null}
      {tab === 'earth' ? <Earth /> : null}
    </ExploreScreen>
  );
}
