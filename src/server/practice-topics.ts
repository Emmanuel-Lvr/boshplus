import digests from '@/academic/syllabus/digests.json';
import outline from '@/academic/syllabus/gce-outline.json';
import { getSubject } from '@/academic/subjects';
import { getOfficialSpecialty, resolveSpecialtyId, specialtyTitle } from '@/academic/syllabus';
import type { AcademicProfile } from '@/academic/types';

export interface PracticeTopic {
  id: string;
  title: string;
  /** What the topic covers, given to the question writer as context. */
  hint?: string;
}

export interface TopicGroup {
  /** The subject id for GCE, the specialty id for HND / BTS. */
  id: string;
  name: string;
  topics: PracticeTopic[];
}

/**
 * Topic headings copied from the GCE Board's own syllabuses (camgceb.org): the three it publishes for free.
 * Other GCE subjects use the unofficial outline gathered from public websites (see docs/gce-syllabuses).
 */
const BOARD_TOPICS: Record<string, { title: string; hint: string }[]> = {
  O0550: [
    { title: 'Map Reading and Interpretation', hint: 'map skills: marginal information, conventional signs, grid references, directions and bearings, scale, relief, drainage, land use' },
    { title: 'Physical Geography', hint: 'the earth in the solar system, hydrology, meteorology and climatology, weather elements and climate' },
    { title: 'Human Geography', hint: 'population, settlement, economic activities, with examples from less and more industrialised countries' },
    { title: 'The Geography of Cameroon', hint: 'human and physical geography of Cameroon' },
  ],
  O0590: [
    { title: 'The Foundation of Logic', hint: 'what logic is, its uses and the three operations of the mind' },
    { title: 'Simple Apprehension: Words and Terms', hint: 'terms, their kinds, extension and comprehension' },
    { title: 'Definitions and Logical Division', hint: 'rules of definition and of division' },
    { title: 'Propositions', hint: 'kinds of proposition, quality and quantity, the square of opposition' },
    { title: 'Introduction to Symbolic Logic', hint: 'negation, conjunction, disjunction, material implication, bi-conditional, truth tables' },
    { title: 'Reasoning and Immediate Inference', hint: 'opposition, conversion, obversion' },
    { title: 'Mediate Inference (Syllogism)', hint: 'figures, moods and rules of the categorical syllogism' },
    { title: 'Other Types of Arguments', hint: 'hypothetical, disjunctive and other argument forms' },
    { title: 'Informal Fallacies', hint: 'fallacies of language, relevance and ambiguity' },
  ],
  A0730: [
    { title: 'Reading Comprehension', hint: 'understanding and answering questions on passages' },
    { title: 'Grammar', hint: 'tenses, modals, reported speech, sentence structure, punctuation, word order' },
    { title: 'Vocabulary', hint: 'word choice, affixes, idioms, figures of speech, synonyms and antonyms' },
    { title: 'Speech Work', hint: 'sounds, stress and intonation of English' },
    { title: 'Composition', hint: 'narrative, descriptive, expository and argumentative writing, letters' },
    { title: 'Summary Writing', hint: 'selecting and condensing the main points of a passage' },
    { title: 'Text Reconstruction and Editing', hint: 'rewriting and correcting texts' },
    { title: 'Prescribed Texts', hint: 'themes, characters and style in the set texts' },
    { title: 'Creative Writing', hint: 'writing stories, poems and other creative pieces' },
  ],
};

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** "Algebra & Functions (~25%): quadratics, ..." or "Pure Mathematics: Calculus (~25%): ..." -> title and hint. */
function splitDomain(line: string): { title: string; hint?: string } {
  const weighted = line.match(/^(.*?)\s*\(~?\d+%\)\s*:\s*(.*)$/);
  if (weighted) return { title: clean(weighted[1]), hint: clean(weighted[2]) || undefined };
  const colon = line.indexOf(':');
  return colon === -1 ? { title: clean(line) } : { title: clean(line.slice(0, colon)), hint: clean(line.slice(colon + 1)) || undefined };
}

/** Course units of a HND / BTS specialty, from the ministry programme: "- IGL111 Title: topics ...". */
function unitsOf(specialtyId: string): PracticeTopic[] {
  const text = (digests as Record<string, string>)[specialtyId] ?? '';
  const out: PracticeTopic[] = [];
  const seen = new Set<string>();
  for (const line of text.split('\n')) {
    const m = line.match(/^- ([A-Z]{2,7}\d{3}[A-Z]?) (.+?)(?::\s*(.*))?$/);
    if (!m || seen.has(m[1])) continue;
    seen.add(m[1]);
    out.push({ id: m[1], title: clean(m[2]), hint: m[3] ? clean(m[3]).slice(0, 360) : undefined });
  }
  return out;
}

/** The topics a student can practise: grouped by subject for GCE, and by their specialty for HND / BTS. */
export function topicsFor(profile: AcademicProfile): TopicGroup[] {
  if (profile.path === 'HND' || profile.path === 'BTS') {
    const id = resolveSpecialtyId(profile.path, profile.specialization);
    const specialty = getOfficialSpecialty(id);
    if (!id || !specialty) return [];
    return [{ id, name: specialtyTitle(specialty), topics: unitsOf(id) }];
  }

  const level = profile.path === 'GCE_OL' ? 'O' : 'A';
  const groups: TopicGroup[] = [];
  for (const subjectId of profile.subjects) {
    const subject = getSubject(subjectId);
    if (!subject) continue;
    const code = subject.code;
    const board = code ? BOARD_TOPICS[`${level}${code.padStart(4, '0')}`] : undefined;
    const entry = code ? (outline as Record<string, { domains?: string[]; topics?: string[] }>)[`${level}${code}`] : undefined;
    let topics: PracticeTopic[] = [];
    if (board) topics = board.map((t, i) => ({ id: `${subjectId}:${i}`, ...t }));
    else if (entry?.domains) topics = entry.domains.map((d, i) => ({ id: `${subjectId}:${i}`, ...splitDomain(d) }));
    else if (entry?.topics) topics = entry.topics.map((d, i) => ({ id: `${subjectId}:${i}`, ...splitDomain(d) }));
    groups.push({ id: subjectId, name: subject.name, topics });
  }
  return groups;
}
