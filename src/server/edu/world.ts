import type { Country, CountryRow, CountryStat, Holiday, Place, Rates } from '@/edu/types';

import { DAY, EduError, HOUR, arr, cached, num, obj, op, plain, qs, request, spaced, within } from './core';

/**
 * World Explorer sources: World Bank (countries, capitals, regions, statistics), Wikidata (languages, currencies), Frankfurter
 * (exchange rates from the European Central Bank), Nager.Date (public holidays), Nominatim (OpenStreetMap place search).
 * REST Countries is registered too, but its free versions were shut down and the current one needs an account key.
 */

/** ISO codes of the 54 African Union member states recognised by the UN. */
const AFRICA = new Set('DZ AO BJ BW BF BI CV CM CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW'.split(' '));

const iso2 = (v: unknown) => (typeof v === 'string' && /^[A-Za-z]{2}$/.test(v) ? v.toUpperCase() : '');
/** Flag pictures come from flagcdn.com (public-domain flags, free to hotlink). */
export const flagUrl = (code: string) => `https://flagcdn.com/w160/${code.toLowerCase()}.png`;

function shapeCountryRow(c: unknown): (CountryRow & { income: string; latitude: number | null; longitude: number | null }) | null {
  const country = obj(c);
  const code = iso2(country.iso2Code);
  // The World Bank list mixes real countries with groups such as "Africa Eastern and Southern"; groups have region "NA".
  if (!code || obj(country.region).id === 'NA' || !plain(country.name)) return null;
  return {
    code,
    name: plain(country.name, 80),
    region: plain(obj(country.region).value, 80),
    capital: plain(country.capitalCity, 80),
    flag: flagUrl(code),
    african: AFRICA.has(code),
    income: plain(obj(country.incomeLevel).value, 40),
    latitude: num(country.latitude),
    longitude: num(country.longitude),
  };
}

/** Cameroon first, then the rest of Africa, then everyone else; A to Z inside each group. */
export function shapeCountries(raw: unknown): CountryRow[] {
  const rank = (c: CountryRow) => (c.code === 'CM' ? 0 : c.african ? 1 : 2);
  return arr(arr(raw)[1])
    .map(shapeCountryRow)
    .filter((c): c is NonNullable<typeof c> => !!c)
    .map(({ code, name, region, capital, flag, african }) => ({ code, name, region, capital, flag, african }))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

export const INDICATORS = [
  ['SP.POP.TOTL', 'Population'],
  ['NY.GDP.MKTP.CD', 'Size of the economy (GDP, US$)'],
  ['NY.GDP.PCAP.CD', 'GDP per person (US$)'],
  ['SP.DYN.LE00.IN', 'Life expectancy (years)'],
  ['SE.ADT.LITR.ZS', 'Adults who can read (%)'],
  ['SP.URB.TOTL.IN.ZS', 'People living in towns (%)'],
  ['EG.ELC.ACCS.ZS', 'People with electricity (%)'],
  ['IT.NET.USER.ZS', 'People using the internet (%)'],
] as const;
const INDICATOR_IDS = INDICATORS.map((i) => i[0]);

export function shapeIndicator(raw: unknown, id: string, label: string): CountryStat {
  const row = obj(arr(arr(raw)[1])[0]);
  return { id, label, value: num(row.value), year: plain(row.date, 9) };
}

export function shapeSeries(raw: unknown): { year: number; value: number }[] {
  return arr(arr(raw)[1])
    .map((r) => ({ year: num(obj(r).date), value: num(obj(r).value) }))
    .filter((p): p is { year: number; value: number } => p.year !== null && p.value !== null)
    .sort((a, b) => a.year - b.year);
}

export function shapeCountryFacts(raw: unknown): { languages: string[]; currencies: { name: string; code: string }[] } {
  const languages = new Set<string>();
  const currencies = new Map<string, string>();
  for (const b of arr(obj(obj(raw).results).bindings)) {
    const row = obj(b);
    const language = plain(obj(row.langLabel).value, 60);
    const currency = plain(obj(row.curLabel).value, 60);
    const code = plain(obj(row.code).value, 3);
    // A label that is still a Wikidata id (Q123) means there is no English name: skip it.
    if (language && !/^Q\d+$/.test(language)) languages.add(language);
    if (currency && !/^Q\d+$/.test(currency)) currencies.set(currency, /^[A-Z]{3}$/.test(code) ? code : '');
  }
  return { languages: [...languages].slice(0, 12), currencies: [...currencies].map(([name, code]) => ({ name, code })).slice(0, 4) };
}

const WB = 'https://api.worldbank.org/v2';
const code2 = (q: { text: (n: string, max: number) => string }) => {
  const code = iso2(q.text('code', 2));
  if (!code) throw new EduError('bad_request');
  return code;
};

export const worldBank = {
  countries: op({
    ttl: 30 * DAY,
    params: () => ({}),
    run: async () => {
      const items = shapeCountries(await request(`${WB}/country?format=json&per_page=400`, { provider: 'worldBank', timeoutMs: 15000 }));
      if (items.length < 100) throw new EduError('bad_response');
      return items;
    },
  }),
  country: op({
    // Not cached as a whole: each part below is cached on its own, so a figure that failed once is asked again next time
    // instead of being remembered as "no data" for a week.
    ttl: 0,
    params: (q) => ({ code: code2(q) }),
    run: async ({ code }): Promise<Country> => {
      const base = await cached('worldBank', `worldBank.base|${code}`, 30 * DAY, async () => {
        const row = shapeCountryRow(arr(arr(await request(`${WB}/country/${code}?format=json`, { provider: 'worldBank', timeoutMs: 10000 }))[1])[0]);
        if (!row) throw new EduError('not_found');
        return row;
      });
      // One request per figure (the World Bank refuses several at once). A figure that fails is shown as "no data", not an error.
      // The World Bank can take most of a minute over a figure it has not been asked for lately, so each one gets eight seconds here
      // and carries on in the background: it shows as "no data yet" this time and is there on the next visit.
      const stats = Promise.all(
        INDICATORS.map(([id, label]) => {
          const missing = (): CountryStat => ({ id, label, value: null, year: '' });
          const work = cached('worldBank', `worldBank.stat|${code}|${id}`, 7 * DAY, async () => shapeIndicator(await request(`${WB}/country/${code}/indicator/${id}?format=json&mrnev=1`, { provider: 'worldBank', timeoutMs: 70000, retries: 0 }), id, label));
          return within(work, 8000, missing).catch(missing);
        }),
      );
      const query = `SELECT ?langLabel ?curLabel ?code WHERE { ?c wdt:P297 "${code}". OPTIONAL { ?c wdt:P37 ?lang } OPTIONAL { ?c wdt:P38 ?cur. OPTIONAL { ?cur wdt:P498 ?code } } SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } } LIMIT 60`;
      const facts = cached('wikidata', `wikidata.country|${code}`, 30 * DAY, async () => shapeCountryFacts(await request(`https://query.wikidata.org/sparql?${qs({ query, format: 'json' })}`, { provider: 'wikidata', timeoutMs: 10000, retries: 1 }))).catch(() => ({ languages: [] as string[], currencies: [] as { name: string; code: string }[] }));
      return { ...base, ...(await facts), stats: await stats };
    },
  }),
  series: op({
    ttl: 7 * DAY,
    params: (q) => ({ code: code2(q), indicator: q.oneOf('indicator', INDICATOR_IDS, 'SP.POP.TOTL') }),
    run: async ({ code, indicator }) => ({
      indicator,
      label: INDICATORS.find((i) => i[0] === indicator)?.[1] ?? indicator,
      points: shapeSeries(await request(`${WB}/country/${code}/indicator/${indicator}?format=json&per_page=30&mrv=30`, { provider: 'worldBank', timeoutMs: 70000, retries: 0 })),
    }),
  }),
};

/**
 * The CFA francs are fixed to the euro by treaty: 1 EUR = 655.957 XAF (Central Africa, Cameroon's money) = 655.957 XOF (West
 * Africa). The European Central Bank does not publish them, so they are worked out from the euro rate and marked as a peg.
 */
export const CFA_PER_EUR = 655.957;

export function shapeRates(raw: unknown): Rates {
  const body = obj(raw);
  const rates: Record<string, number> = { EUR: 1 };
  for (const [code, value] of Object.entries(obj(body.rates))) if (/^[A-Z]{3}$/.test(code) && typeof value === 'number' && value > 0) rates[code] = value;
  if (body.base !== 'EUR' || Object.keys(rates).length < 10) throw new EduError('bad_response');
  rates.XAF = CFA_PER_EUR;
  rates.XOF = CFA_PER_EUR;
  return { base: 'EUR', date: plain(body.date, 10), rates, pegged: ['XAF', 'XOF'] };
}

export const frankfurter = {
  rates: op({
    ttl: 6 * HOUR,
    params: () => ({}),
    run: async () => shapeRates(await request('https://api.frankfurter.dev/v1/latest?base=EUR', { provider: 'frankfurter' })),
  }),
};

export function shapeHolidays(raw: unknown): Holiday[] {
  return arr(raw)
    .map((h) => ({ date: plain(obj(h).date, 10), name: plain(obj(h).name, 100), localName: plain(obj(h).localName, 100) }))
    .filter((h) => /^\d{4}-\d{2}-\d{2}$/.test(h.date) && h.name);
}

export const nagerDate = {
  holidays: op({
    ttl: 30 * DAY,
    params: (q) => ({ code: code2(q), year: q.int('year', 2000, 2100, new Date().getUTCFullYear()) }),
    run: async ({ code, year }) => {
      // 204 (no content) and 404 both mean "this country is not covered".
      const raw = await request<string>(`https://date.nager.at/api/v3/PublicHolidays/${year}/${code}`, { provider: 'nagerDate', as: 'text', emptyOn: [404] });
      let parsed: unknown = [];
      try {
        parsed = raw ? JSON.parse(raw) : [];
      } catch {
        throw new EduError('bad_response');
      }
      return { year, covered: !!raw, items: shapeHolidays(parsed) };
    },
  }),
};

export function shapePlaces(raw: unknown): Place[] {
  return arr(raw)
    .map((p) => {
      const place = obj(p);
      const type = plain(place.osm_type, 10);
      const id = num(place.osm_id);
      return {
        name: plain(place.display_name, 200),
        latitude: num(place.lat) ?? NaN,
        longitude: num(place.lon) ?? NaN,
        kind: plain(place.addresstype ?? place.type, 40).replace(/_/g, ' '),
        url: /^(node|way|relation)$/.test(type) && id ? `https://www.openstreetmap.org/${type}/${id}` : 'https://www.openstreetmap.org',
      };
    })
    .filter((p) => p.name && Number.isFinite(p.latitude) && Number.isFinite(p.longitude));
}

export const nominatim = {
  /**
   * Place search on OpenStreetMap's public Nominatim. Its usage policy: at most one request a second, a User-Agent that names
   * the app, results cached, and no search-as-you-type. So: paced here, cached for 30 days, and the app only searches on Submit.
   */
  search: op({
    ttl: 30 * DAY,
    params: (q) => ({ q: q.text('q', 120, 2) }),
    run: async ({ q }) => shapePlaces(await cached('nominatim', `nominatim.raw|${q.toLowerCase()}`, 60, () => spaced('nominatim', 1100, () => request(`https://nominatim.openstreetmap.org/search?${qs({ q, format: 'jsonv2', limit: 6, 'accept-language': 'en' })}`, { provider: 'nominatim', retries: 0, timeoutMs: 12000 })), { shared: false })),
  }),
};

/** REST Countries: versions 1 to 4 were switched off; version 5 needs a free account key and its answer shape is unverified here. */
export const restCountries = {
  country: op({
    ttl: 30 * DAY,
    params: (q) => ({ code: code2(q) }),
    run: async ({ code }, env) => {
      if (!env.REST_COUNTRIES_API_KEY) throw new EduError('not_configured');
      return request(`https://restcountries.com/v5/alpha/${code}`, { provider: 'restCountries', headers: { authorization: `Bearer ${env.REST_COUNTRIES_API_KEY}` } });
    },
  }),
};
