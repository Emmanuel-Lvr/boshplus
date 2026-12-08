import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { BlockSkeleton, ChipRow, Empty, ExploreScreen, ListSkeleton, Problem, SourceLine, openLink } from '@/components/edu/parts';
import { Btn, Col, Field, KCard, KPill, Ms, Note, Row, SearchBox, Sect, Seg, T, kp } from '@/components/kit';
import { convert, currencyCodes, filterCountries, money, orderCountries } from '@/edu/money';
import type { CountryRow, Place, Rates } from '@/edu/types';
import { useEdu } from '@/edu/useEdu';

type Tab = 'countries' | 'money' | 'places';

function Flag({ uri, size = 40 }: { uri: string; size?: number }) {
  const p = kp();
  return <Image source={uri ? { uri } : undefined} contentFit="cover" accessibilityIgnoresInvertColors style={{ width: size, height: Math.round(size * 0.7), borderRadius: 6, backgroundColor: p.track, borderWidth: 1, borderColor: p.line }} />;
}

function Countries() {
  const router = useRouter();
  const p = kp();
  const [text, setText] = useState('');
  const [where, setWhere] = useState<'africa' | 'world'>('africa');
  const [shown, setShown] = useState(40);
  const list = useEdu<CountryRow[]>('worldBank.countries');
  const rows = filterCountries(orderCountries(list.data ?? []), text, where === 'africa');
  const open = (row: CountryRow) => router.push({ pathname: '/explore/country', params: { code: row.code, name: row.name } } as never);

  return (
    <>
      <SearchBox placeholder="Search a country or a capital" value={text} onChangeText={(v) => { setText(v); setShown(40); }} autoCorrect={false} />
      <ChipRow
        label="Which countries"
        value={where}
        onChange={(key) => { setWhere(key); setShown(40); }}
        items={[
          { key: 'africa', label: 'Africa' },
          { key: 'world', label: 'The whole world' },
        ]}
      />
      {list.status === 'loading' ? <ListSkeleton /> : null}
      {list.status === 'error' && list.error ? <Problem error={list.error} onRetry={list.reload} /> : null}
      {list.status === 'ready' && rows.length === 0 ? <Empty icon="search_off" title="No country found" body={where === 'africa' ? 'Try “The whole world”, or check the spelling.' : 'Check the spelling.'} /> : null}
      {list.status === 'ready' && rows.length > 0 ? (
        <Col gap={10}>
          {rows.slice(0, shown).map((row) => (
            <KCard key={row.code} tight flat onPress={() => open(row)} accessibilityRole="button" accessibilityLabel={`${row.name}. Capital: ${row.capital || 'not listed'}. ${row.region}`}>
              <Row gap={12}>
                <Flag uri={row.flag} />
                <Col gap={2} f1>
                  <T w="800">{row.name}</T>
                  <T k="sm" color={p.sub} numberOfLines={1}>
                    {[row.capital, row.region].filter(Boolean).join(' · ')}
                  </T>
                </Col>
                {row.code === 'CM' ? <KPill label="HOME" tone="mint" /> : null}
                <Ms name="chevron_right" size={22} color={p.mute} />
              </Row>
            </KCard>
          ))}
          {rows.length > shown ? <Btn tone="soft" label={`Show more (${rows.length - shown} left)`} onPress={() => setShown(shown + 40)} /> : null}
          <SourceLine source={list.source} note="flags from flagcdn.com" />
        </Col>
      ) : null}
    </>
  );
}

function Money() {
  const p = kp();
  const rates = useEdu<Rates>('frankfurter.rates');
  const [amount, setAmount] = useState('1000');
  const [from, setFrom] = useState('XAF');
  const [to, setTo] = useState('EUR');
  if (rates.status === 'loading' || rates.status === 'idle') return <BlockSkeleton lines={4} />;
  if (rates.status === 'error' || !rates.data) return rates.error ? <Problem error={rates.error} onRetry={rates.reload} /> : null;

  const codes = currencyCodes(rates.data).map((code) => ({ key: code, label: code }));
  const value = Number(amount.replace(/\s/g, '').replace(',', '.'));
  const result = amount.trim() ? convert(value, from, to, rates.data) : null;
  const one = convert(1, from, to, rates.data);
  const pegged = [from, to].filter((code) => rates.data?.pegged.includes(code));

  return (
    <>
      <Col gap={8}>
        <Sect title="Amount" />
        <Field value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0" accessibilityLabel="Amount to convert" />
      </Col>
      <Col gap={8}>
        <Sect title="From" />
        <ChipRow label="From currency" value={from} onChange={setFrom} items={codes} />
      </Col>
      <Col gap={8}>
        <Sect title="To" right={<Btn sm tone="ghost" icon="swap_vert" label="Swap" accessibilityLabel="Swap the two currencies" onPress={() => { setFrom(to); setTo(from); }} />} />
        <ChipRow label="To currency" value={to} onChange={setTo} items={codes} />
      </Col>
      <KCard flat bg={p.tint} style={{ gap: 4 }}>
        <View accessible accessibilityLiveRegion="polite" style={{ gap: 4 }}>
          {result === null ? (
            <T k="b">{amount.trim() ? 'Type the amount as a number, for example 1500.' : 'Type an amount above.'}</T>
          ) : (
            <>
              <T k="tag" color={p.onTint}>
                {money(value)} {from} is about
              </T>
              <T k="big" selectable>
                {money(result)} {to}
              </T>
            </>
          )}
          {one !== null ? (
            <T k="sm" color={p.sub}>
              1 {from} = {one >= 1 ? money(one) : one.toPrecision(4)} {to} · rates of {rates.data.date}
            </T>
          ) : null}
        </View>
      </KCard>
      {pegged.length > 0 ? <Note icon="link">The CFA franc ({pegged.join(' and ')}) is tied to the euro at a fixed rate: 1 euro = 655.957 CFA francs. That rate is set by law, not by the market.</Note> : null}
      <Note icon="info">Reference rates published by central banks, for learning. Banks and money-transfer shops use their own rates and add fees.</Note>
      <SourceLine source={rates.source} />
    </>
  );
}

function Places() {
  const p = kp();
  const [text, setText] = useState('');
  const [asked, setAsked] = useState('');
  // OpenStreetMap asks apps not to search on every keystroke, so this one only searches when the student presses Search.
  const places = useEdu<Place[]>(asked.length >= 2 ? 'nominatim.search' : null, { q: asked });
  const submit = () => setAsked(text.trim());
  return (
    <>
      <SearchBox placeholder="A town, river, mountain or address" value={text} onChangeText={setText} autoCorrect={false} returnKeyType="search" onSubmitEditing={submit} />
      <Btn label="Search" icon="search" disabled={text.trim().length < 2} onPress={submit} />
      {places.status === 'idle' ? <Note icon="pin_drop">Find where a place is: its region, country and coordinates. Try “Limbe”, “Mount Cameroon” or “Lake Chad”.</Note> : null}
      {places.status === 'loading' ? <ListSkeleton rows={3} picture={false} /> : null}
      {places.status === 'error' && places.error ? <Problem error={places.error} onRetry={places.reload} /> : null}
      {places.status === 'ready' && places.data && places.data.length === 0 ? <Empty icon="search_off" title="No place found" body="Check the spelling, or add the country after the name." /> : null}
      {places.status === 'ready' && places.data && places.data.length > 0 ? (
        <Col gap={10}>
          {places.data.map((place) => (
            <KCard key={`${place.url}-${place.name}`} tight flat onPress={() => openLink(place.url)} accessibilityRole="link" accessibilityLabel={`${place.name}. ${place.kind}. Opens OpenStreetMap.`}>
              <Row gap={12} top>
                <Ms name="pin_drop" size={24} color={p.primary} />
                <Col gap={2} f1>
                  <T k="b" w="700">
                    {place.name}
                  </T>
                  <T k="sm" color={p.sub}>
                    {[place.kind, `${Math.abs(place.latitude).toFixed(3)}° ${place.latitude >= 0 ? 'N' : 'S'}, ${Math.abs(place.longitude).toFixed(3)}° ${place.longitude >= 0 ? 'E' : 'W'}`].filter(Boolean).join(' · ')}
                  </T>
                </Col>
                <Ms name="open_in_new" size={18} color={p.mute} />
              </Row>
            </KCard>
          ))}
          <SourceLine source={places.source} />
        </Col>
      ) : null}
    </>
  );
}

/** World Explorer: countries (Cameroon and Africa first), a currency converter, and a place finder. */
export default function WorldScreen() {
  const [tab, setTab] = useState<Tab>('countries');
  return (
    <ExploreScreen title="World Explorer">
      <Seg
        value={tab}
        onChange={(key) => setTab(key as Tab)}
        items={[
          { key: 'countries', label: 'Countries' },
          { key: 'money', label: 'Money' },
          { key: 'places', label: 'Places' },
        ]}
      />
      {tab === 'countries' ? <Countries /> : null}
      {tab === 'money' ? <Money /> : null}
      {tab === 'places' ? <Places /> : null}
    </ExploreScreen>
  );
}
