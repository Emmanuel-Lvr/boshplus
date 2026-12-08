import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { BlockSkeleton, ChipRow, Empty, ExploreScreen, Fact, ListSkeleton, Problem, SourceLine, shortNumber } from '@/components/edu/parts';
import { Bar, Btn, Col, KCard, Row, Sect, T, kp } from '@/components/kit';
import type { Country, CountryStat, Holiday } from '@/edu/types';
import { useEdu } from '@/edu/useEdu';

interface Series {
  indicator: string;
  label: string;
  points: { year: number; value: number }[];
}

const statText = (stat: CountryStat) => {
  if (stat.value === null) return 'No data yet';
  if (/\(%\)/.test(stat.label)) return `${stat.value.toFixed(1)}%`;
  if (/US\$/.test(stat.label)) return `US$ ${shortNumber(stat.value)}`;
  if (/years/.test(stat.label)) return `${stat.value.toFixed(1)} years`;
  return shortNumber(stat.value);
};
const cleanLabel = (label: string) => label.replace(/\s*\((%|years)\)$/, '');
const dayOf = (iso: string) => {
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC' });
};

/** One country: flag, capital, languages, money, key figures with their trend, and its public holidays. */
export default function CountryScreen() {
  const router = useRouter();
  const p = kp();
  const params = useLocalSearchParams<{ code?: string; name?: string }>();
  const code = typeof params.code === 'string' && /^[A-Za-z]{2}$/.test(params.code) ? params.code.toUpperCase() : '';
  const name = typeof params.name === 'string' ? params.name : 'Country';
  const year = new Date().getFullYear();
  const country = useEdu<Country>(code ? 'worldBank.country' : null, { code });
  const [indicator, setIndicator] = useState('SP.POP.TOTL');
  const series = useEdu<Series>(code && country.status === 'ready' ? 'worldBank.series' : null, { code, indicator });
  const holidays = useEdu<{ year: number; covered: boolean; items: Holiday[] }>(code ? 'nagerDate.holidays' : null, { code, year });

  if (!code) {
    return (
      <ExploreScreen title="Country">
        <Empty icon="public" title="This country could not be opened" body="Go back and choose it from the list again." />
      </ExploreScreen>
    );
  }
  const data = country.data;
  const stats = data?.stats ?? [];
  const points = (series.data?.points ?? []).slice(-12);
  const top = Math.max(...points.map((pt) => pt.value), 0);
  const seriesStat = stats.find((s) => s.id === indicator);

  return (
    <ExploreScreen title={data?.name ?? name}>
      {country.status === 'loading' ? <BlockSkeleton lines={7} /> : null}
      {country.status === 'error' && country.error ? <Problem error={country.error} onRetry={country.reload} /> : null}
      {data ? (
        <>
          <Row gap={14}>
            <Image source={data.flag ? { uri: data.flag } : undefined} contentFit="cover" accessibilityLabel={`Flag of ${data.name}`} style={{ width: 96, height: 66, borderRadius: 10, backgroundColor: p.track, borderWidth: 1, borderColor: p.line }} />
            <Col gap={2} f1>
              <T k="h1" accessibilityRole="header">
                {data.name}
              </T>
              <T k="sm" color={p.sub}>
                {data.region}
              </T>
            </Col>
          </Row>

          <KCard tight flat>
            <Fact label="Capital" value={data.capital || 'Not listed'} />
            <Fact label="Languages" value={data.languages.join(', ') || 'Not listed'} />
            <Fact label="Money" value={data.currencies.map((c) => (c.code ? `${c.name} (${c.code})` : c.name)).join(', ') || 'Not listed'} />
            <Fact label="Income group" value={data.income || 'Not listed'} last />
          </KCard>
          <SourceLine source={country.source} note="languages and money from Wikidata" />

          <Col gap={8}>
            <Sect title="Key figures" />
            <KCard tight flat>
              {stats.map((stat, i) => (
                <Fact key={stat.id} label={cleanLabel(stat.label)} value={`${statText(stat)}${stat.value !== null && stat.year ? `  (${stat.year})` : ''}`} last={i === stats.length - 1} />
              ))}
            </KCard>
            {stats.some((s) => s.value === null) ? (
              <T k="sm" size={12} lh={16} color={p.mute}>
                “No data yet” means the World Bank was slow or has no recent figure. Open this country again in a minute.
              </T>
            ) : null}
          </Col>

          <Col gap={8}>
            <Sect title="Over the years" />
            <ChipRow label="Which figure" value={indicator} onChange={setIndicator} items={stats.map((s) => ({ key: s.id, label: cleanLabel(s.label).replace(/\s*\(.*\)$/, '') }))} />
            {series.status === 'loading' ? <ListSkeleton rows={2} picture={false} /> : null}
            {series.status === 'error' && series.error ? <Problem error={series.error} onRetry={series.reload} /> : null}
            {series.status === 'ready' && points.length === 0 ? <Empty icon="show_chart" title="No yearly figures" body="The World Bank has no yearly record of this figure for this country." /> : null}
            {series.status === 'ready' && points.length > 0 ? (
              <KCard tight flat style={{ gap: 8 }}>
                {points.map((point) => (
                  <View key={point.year} accessible accessibilityLabel={`${point.year}: ${statText({ id: indicator, label: seriesStat?.label ?? series.data?.label ?? '', value: point.value, year: String(point.year) })}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <T k="sm" color={p.sub} style={{ width: 40 }}>
                      {point.year}
                    </T>
                    <Bar thin value={top > 0 ? (point.value / top) * 100 : 0} tone="mint" style={{ flex: 1 }} />
                    <T k="sm" w="700" style={{ width: 104, textAlign: 'right' }} numberOfLines={1}>
                      {statText({ id: indicator, label: seriesStat?.label ?? series.data?.label ?? '', value: point.value, year: '' })}
                    </T>
                  </View>
                ))}
              </KCard>
            ) : null}
            {series.status === 'ready' ? <SourceLine source={series.source} /> : null}
          </Col>
        </>
      ) : null}

      <Col gap={8}>
        <Sect title={`Public holidays in ${year}`} />
        {holidays.status === 'loading' ? <ListSkeleton rows={2} picture={false} /> : null}
        {holidays.status === 'error' && holidays.error ? <Problem error={holidays.error} onRetry={holidays.reload} /> : null}
        {holidays.status === 'ready' && holidays.data && !holidays.data.covered ? <Empty icon="event_busy" title="Holidays not listed" body={`The holiday source (Nager.Date) does not cover ${data?.name ?? name} yet.`} /> : null}
        {holidays.status === 'ready' && holidays.data && holidays.data.covered ? (
          <>
            <KCard tight flat>
              {holidays.data.items.map((holiday, i, all) => (
                <Fact key={`${holiday.date}-${holiday.name}`} label={dayOf(holiday.date)} value={holiday.localName && holiday.localName !== holiday.name ? `${holiday.name} (${holiday.localName})` : holiday.name} last={i === all.length - 1} />
              ))}
            </KCard>
            <SourceLine source={holidays.source} />
          </>
        ) : null}
      </Col>

      <Btn tone="soft" icon="travel_explore" label={`Read about ${data?.name ?? name}`} onPress={() => router.push({ pathname: '/explore/article', params: { title: data?.name ?? name, lang: 'en' } } as never)} />
    </ExploreScreen>
  );
}
