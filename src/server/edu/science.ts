import type { Quake, Species } from '@/edu/types';

import { DAY, EduError, arr, link, num, obj, op, plain, qs, request } from './core';

/** USGS (earthquakes, public domain) and GBIF (the world's shared record of living things). No keys. */

const AREAS = {
  world: {},
  africa: { minlatitude: -36, maxlatitude: 38, minlongitude: -19, maxlongitude: 52 },
  // Within about 1,500 km of Yaoundé: Cameroon and its neighbours, including the Cameroon Volcanic Line.
  cameroon: { latitude: 3.87, longitude: 11.52, maxradiuskm: 1500 },
} as const;
const SPANS = { day: 1, week: 7, month: 30, year: 365 } as const;

export function shapeQuakes(raw: unknown): Quake[] {
  return arr(obj(raw).features)
    .map((f) => {
      const feature = obj(f);
      const p = obj(feature.properties);
      const depth = num(arr(obj(feature.geometry).coordinates)[2]);
      return { id: plain(feature.id, 40), place: plain(p.place, 160) || 'Unnamed place', magnitude: num(p.mag) ?? NaN, time: num(p.time) ?? NaN, depthKm: depth, url: link(p.url, ['usgs.gov']) ?? 'https://earthquake.usgs.gov/earthquakes/map/' };
    })
    .filter((q) => q.id && Number.isFinite(q.magnitude) && Number.isFinite(q.time));
}

export const usgs = {
  quakes: op({
    ttl: 600,
    params: (q) => ({
      area: q.oneOf('area', Object.keys(AREAS) as (keyof typeof AREAS)[], 'world'),
      span: q.oneOf('span', Object.keys(SPANS) as (keyof typeof SPANS)[], 'week'),
      min: q.int('min', 1, 8, 4),
    }),
    run: async ({ area, span, min }) => {
      // Rounded to the hour so everyone asking in the same hour shares one cached answer.
      const start = new Date(Math.floor(Date.now() / 3600000) * 3600000 - SPANS[span] * 86400000).toISOString().slice(0, 19);
      return shapeQuakes(await request(`https://earthquake.usgs.gov/fdsnws/event/1/query?${qs({ format: 'geojson', starttime: start, minmagnitude: min, orderby: 'time', limit: 60, ...AREAS[area] })}`, { provider: 'usgs', timeoutMs: 15000 }));
    },
  }),
};

const BACKBONE = 'd7dddbf4-2cf0-4f39-9b2a-bb099caae36c';
const KINGDOMS = ['any', 'animals', 'plants', 'fungi'] as const;
const KINGDOM_KEY = { animals: 1, plants: 6, fungi: 5 } as const;

const english = (item: Record<string, unknown>) => arr(item.vernacularNames).map(obj).filter((v) => v.language === 'eng').map((v) => plain(v.vernacularName, 80)).filter(Boolean);

function shapeOne(s: unknown, common?: string): Species | null {
  const item = obj(s);
  const key = num(item.key);
  const scientificName = plain(item.canonicalName ?? item.scientificName, 120);
  if (!key || !scientificName) return null;
  return {
    key,
    records: null,
    scientificName,
    commonName: common ?? english(item)[0] ?? plain(item.vernacularName, 80),
    rank: plain(item.rank, 20).toLowerCase(),
    kingdom: plain(item.kingdom, 40),
    phylum: plain(item.phylum, 40),
    className: plain(item.class, 40),
    order: plain(item.order, 40),
    family: plain(item.family, 40),
    // The IUCN Red List category GBIF holds for it, e.g. "vulnerable"; empty when none is recorded.
    status: plain(arr(item.threatStatuses)[0], 40).toLowerCase().replace(/_/g, ' '),
    url: `https://www.gbif.org/species/${key}`,
  };
}

/** GBIF matches any word of any name in any language, so results are re-ordered: an English name equal to the search comes first. */
export function shapeSpecies(raw: unknown, query: string): Species[] {
  const q = query.trim().toLowerCase();
  const scored = arr(obj(raw).results).map((s) => {
    const names = english(obj(s));
    const lower = names.map((n) => n.toLowerCase());
    const canonical = plain(obj(s).canonicalName, 120).toLowerCase();
    const exact = lower.findIndex((n) => n === q);
    const ends = lower.findIndex((n) => n.endsWith(` ${q}`) || n.startsWith(`${q} `));
    const score = canonical === q ? 0 : exact >= 0 ? 1 : ends >= 0 ? 2 : lower.some((n) => n.includes(q)) ? 3 : 4;
    return { score, species: shapeOne(s, names[exact >= 0 ? exact : ends >= 0 ? ends : 0]) };
  });
  return scored
    .filter((s): s is { score: number; species: Species } => !!s.species)
    .sort((a, b) => a.score - b.score)
    .map((s) => s.species)
    .slice(0, 20);
}

const count = (taxonKey: number, country?: string) =>
  request(`https://api.gbif.org/v1/occurrence/search?${qs({ taxonKey, country, limit: 0 })}`, { provider: 'gbif', retries: 1 })
    .then((raw) => num(obj(raw).count))
    .catch(() => null);

export const gbif = {
  search: op({
    ttl: 7 * DAY,
    params: (q) => ({ q: q.text('q', 80, 2), kingdom: q.oneOf('kingdom', KINGDOMS, 'any') }),
    run: async ({ q, kingdom }) => {
      const url = `https://api.gbif.org/v1/species/search?${qs({ q, datasetKey: BACKBONE, rank: 'SPECIES', status: 'ACCEPTED', limit: 60, highertaxonKey: kingdom === 'any' ? undefined : KINGDOM_KEY[kingdom] })}`;
      return shapeSpecies(await request(url, { provider: 'gbif', timeoutMs: 15000 }), q);
    },
  }),
  species: op({
    ttl: 7 * DAY,
    params: (q) => ({ key: q.int('key', 1, 999999999, 0) }),
    run: async ({ key }) => {
      if (!key) throw new EduError('bad_request');
      const [raw, names, world, cameroon] = await Promise.all([
        request(`https://api.gbif.org/v1/species/${key}`, { provider: 'gbif' }),
        request(`https://api.gbif.org/v1/species/${key}/vernacularNames?limit=100`, { provider: 'gbif', retries: 1 }).catch(() => null),
        count(key),
        count(key, 'CM'),
      ]);
      const species = shapeOne({ ...obj(raw), vernacularNames: arr(obj(names).results) });
      if (!species) throw new EduError('not_found');
      return { ...species, records: { world, cameroon } };
    },
  }),
};
