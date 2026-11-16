import type { Tone } from '@/components/kit';

/** The eight sections of the Explore area, as data: the hub, search and tests all read this one list. */
export interface ExploreSection {
  id: 'knowledge' | 'library' | 'research' | 'dictionary' | 'maths' | 'quiz' | 'world' | 'science';
  title: string;
  detail: string;
  icon: string;
  tone: Tone;
  href: `/explore/${string}`;
  /** Where its facts come from, shown on the hub. */
  sources: string;
}

export const EXPLORE_SECTIONS: readonly ExploreSection[] = [
  { id: 'knowledge', title: 'Knowledge Hub', detail: 'Look up any topic: a short article, pictures and related topics.', icon: 'travel_explore', tone: 'blue', href: '/explore/knowledge', sources: 'Wikipedia · Wikidata · Wikimedia Commons' },
  { id: 'library', title: 'Digital Library', detail: 'Find books by title, author or ISBN. Read the free ones.', icon: 'local_library', tone: 'orange', href: '/explore/library', sources: 'Open Library · Project Gutenberg' },
  { id: 'research', title: 'Research Centre', detail: 'Search research papers by topic, author or DOI.', icon: 'biotech', tone: 'violet', href: '/explore/research', sources: 'OpenAlex · Crossref · arXiv' },
  { id: 'dictionary', title: 'Dictionary', detail: 'Meanings, pronunciation, synonyms and antonyms. English and French.', icon: 'dictionary', tone: 'rose', href: '/explore/dictionary', sources: 'Free Dictionary API · Datamuse · Wiktionary' },
  { id: 'maths', title: 'Mathematics Lab', detail: 'Fractions, percentages, powers, trig, logs, and an algebra solver.', icon: 'function', tone: 'cyan', href: '/explore/maths', sources: 'Math.js · Nerdamer (on your phone)' },
  { id: 'quiz', title: 'Quiz Centre', detail: 'General-knowledge quizzes: pick a topic, a level and a timer.', icon: 'quiz', tone: 'gold', href: '/explore/quiz', sources: 'Open Trivia Database' },
  { id: 'world', title: 'World Explorer', detail: 'Countries, flags, capitals, money and holidays. Cameroon and Africa first.', icon: 'public', tone: 'teal', href: '/explore/world', sources: 'World Bank · Wikidata · Frankfurter · Nager.Date · OpenStreetMap' },
  { id: 'science', title: 'Science Explorer', detail: 'Recent earthquakes, and the animals and plants of the world.', icon: 'eco', tone: 'lime', href: '/explore/science', sources: 'USGS · GBIF' },
];
