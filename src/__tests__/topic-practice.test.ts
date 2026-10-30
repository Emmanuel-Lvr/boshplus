/** @jest-environment node */
import { describe, expect, it } from '@jest/globals';

import { bandFor, filterTopics, recentTopics, splitTitle, topicKey, withSet, type TopicRecord } from '@/lib/topic-practice';
import { KEEP_TOPICS, useTopicPractice } from '@/store/topicPractice';

const TOPICS = [
  { id: 'a', title: 'Pure Mathematics: Algebra & Functions', hint: 'polynomials, partial fractions, AP/GP' },
  { id: 'b', title: 'Pure Mathematics: Calculus', hint: 'first principles, chain rule' },
  { id: 'c', title: 'Mechanics: Kinematics & Dynamics', hint: 'projectiles, Newton laws' },
  { id: 'd', title: 'Équations du second degré' },
];

describe('how a topic is named', () => {
  it('splits an area from the topic', () => {
    expect(splitTitle('Pure Mathematics: Calculus')).toEqual({ area: 'Pure Mathematics', name: 'Calculus' });
    expect(splitTitle('Mechanics: Statics & Energy')).toEqual({ area: 'Mechanics', name: 'Statics & Energy' });
  });
  it('leaves a plain title alone, and a colon that is not an area', () => {
    expect(splitTitle('Quadratic equations')).toEqual({ area: null, name: 'Quadratic equations' });
    expect(splitTitle(': odd')).toEqual({ area: null, name: ': odd' });
    expect(splitTitle('Ends with: ')).toEqual({ area: null, name: 'Ends with: ' });
    expect(splitTitle(`${'x'.repeat(50)}: far`)).toEqual({ area: null, name: `${'x'.repeat(50)}: far` });
  });
  it('keys a topic by subject and title, ignoring case and spaces at the ends', () => {
    expect(topicKey('al-math', ' Calculus ')).toBe(topicKey('al-math', 'calculus'));
    expect(topicKey('al-math', 'Calculus')).not.toBe(topicKey('al-physics', 'Calculus'));
  });
});

describe('finding a topic', () => {
  it('lists all of them for an empty search', () => {
    expect(filterTopics(TOPICS, '')).toHaveLength(4);
    expect(filterTopics(TOPICS, '   ')).toHaveLength(4);
  });
  it('needs every word, in the title or the hint', () => {
    expect(filterTopics(TOPICS, 'calculus').map((t) => t.id)).toEqual(['b']);
    expect(filterTopics(TOPICS, 'chain rule').map((t) => t.id)).toEqual(['b']);
    expect(filterTopics(TOPICS, 'pure rule').map((t) => t.id)).toEqual(['b']);
    expect(filterTopics(TOPICS, 'projectiles newton').map((t) => t.id)).toEqual(['c']);
    expect(filterTopics(TOPICS, 'calculus newton')).toEqual([]);
  });
  it('ignores capitals and accents', () => {
    expect(filterTopics(TOPICS, 'EQUATIONS DU SECOND').map((t) => t.id)).toEqual(['d']);
    expect(filterTopics(TOPICS, 'équations').map((t) => t.id)).toEqual(['d']);
  });
});

describe('remembering a topic', () => {
  const set = (score: number, at: number, title = 'Calculus') => ({ title, subjectId: 'al-math', subjectName: 'Maths', score, total: 5, at });
  it('starts a record with the first set', () => {
    expect(withSet(undefined, set(3, 10))).toMatchObject({ best: 3, total: 5, last: 3, attempts: 1, at: 10 });
  });
  it('keeps the best score while the last one follows', () => {
    const first = withSet(undefined, set(4, 10));
    const worse = withSet(first, set(2, 20));
    expect(worse).toMatchObject({ best: 4, last: 2, attempts: 2, at: 20 });
    expect(withSet(worse, set(5, 30))).toMatchObject({ best: 5, last: 5, attempts: 3 });
  });
  it('lists the newest first', () => {
    const rec = (title: string, at: number): TopicRecord => withSet(undefined, set(1, at, title));
    const h = { a: rec('A', 1), b: rec('B', 3), c: rec('C', 2) };
    expect(recentTopics(h, 2).map((r) => r.title)).toEqual(['B', 'C']);
    expect(recentTopics({}, 3)).toEqual([]);
  });
  it('reads a score as great, good or keep going', () => {
    expect([5, 4, 3, 2, 0].map((s) => bandFor(s, 5))).toEqual(['great', 'great', 'good', 'keep', 'keep']);
    expect(bandFor(0, 0)).toBe('keep');
  });
});

describe('the practice history', () => {
  it('records sets per topic and keeps only the newest', () => {
    useTopicPractice.getState().reset();
    const { record } = useTopicPractice.getState();
    record({ title: 'Calculus', subjectId: 'al-math', subjectName: 'Maths', score: 4, total: 5 });
    record({ title: 'calculus', subjectId: 'al-math', subjectName: 'Maths', score: 2, total: 5 });
    const entries = Object.values(useTopicPractice.getState().history);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ best: 4, last: 2, attempts: 2 });
    for (let i = 0; i < KEEP_TOPICS + 10; i += 1) record({ title: `Topic ${i}`, subjectId: 'al-math', subjectName: 'Maths', score: 1, total: 5 });
    expect(Object.keys(useTopicPractice.getState().history).length).toBeLessThanOrEqual(KEEP_TOPICS);
    useTopicPractice.getState().reset();
    expect(useTopicPractice.getState().history).toEqual({});
  });
});
