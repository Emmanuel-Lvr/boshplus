import { describe, expect, test } from '@jest/globals';

import { STATUS_LOOK, ago } from '../admin';
import { asDoi, httpsHost, parseBook, parsePaper, readerAllows } from '../links';
import { convert, currencyCodes, filterCountries, money, orderCountries } from '../money';
import { QUIZ_SOURCES, markQuiz } from '../quizSource';
import { EXPLORE_SECTIONS } from '../sections';
import { isBookSaved, quizSummary, useEduStore } from '../store';
import type { Book, CountryRow, Rates } from '../types';

describe('links', () => {
  test('only https addresses have a host', () => {
    expect(httpsHost('https://www.Gutenberg.org/ebooks/1')).toBe('www.gutenberg.org');
    expect(httpsHost('http://gutenberg.org/')).toBeNull();
    expect(httpsHost('javascript:alert(1)')).toBeNull();
    expect(httpsHost(null)).toBeNull();
  });
  test('the reader opens only the free libraries', () => {
    expect(readerAllows('https://www.gutenberg.org/ebooks/84.html.images')).toBe(true);
    expect(readerAllows('https://archive.org/details/x')).toBe(true);
    expect(readerAllows('https://openlibrary.org/works/OL1W')).toBe(true);
    expect(readerAllows('https://gutenberg.org.evil.com/')).toBe(false);
    expect(readerAllows('https://evilgutenberg.org/')).toBe(false);
    expect(readerAllows('https://user@evil.com/gutenberg.org')).toBe(false);
    expect(readerAllows('http://www.gutenberg.org/')).toBe(false);
    expect(readerAllows('https://example.com/?u=https://archive.org')).toBe(false);
  });
  test('a DOI in any of the usual forms', () => {
    expect(asDoi('10.1038/nature12373')).toBe('10.1038/nature12373');
    expect(asDoi(' doi: 10.1038/nature12373 ')).toBe('10.1038/nature12373');
    expect(asDoi('https://doi.org/10.1038/nature12373')).toBe('10.1038/nature12373');
    expect(asDoi('malaria in Cameroon')).toBeNull();
  });
  const book: Book = { id: 'OL1W', source: 'openlibrary', title: 'Things Fall Apart', authors: ['Chinua Achebe'], year: 1958, publisher: '', cover: null, description: '', url: 'https://openlibrary.org/works/OL1W', readUrl: null, access: 'info' };
  test('a book handed between screens is checked', () => {
    expect(parseBook(JSON.stringify(book))).toEqual(book);
    expect(parseBook(JSON.stringify({ ...book, source: 'pirate' }))).toBeNull();
    expect(parseBook(JSON.stringify({ ...book, access: 'anything' }))?.access).toBe('info');
    expect(parseBook('{not json')).toBeNull();
    expect(parseBook(undefined)).toBeNull();
  });
  test('a paper is never called open access unless the source said so', () => {
    const raw = { id: 'W1', source: 'crossref', title: 'T', authors: ['A'], url: 'https://doi.org/10.1/x' };
    expect(parsePaper(JSON.stringify(raw))?.openAccess).toBeNull();
    expect(parsePaper(JSON.stringify({ ...raw, openAccess: 'yes' }))?.openAccess).toBeNull();
    expect(parsePaper(JSON.stringify({ ...raw, openAccess: true }))?.openAccess).toBe(true);
    expect(parsePaper(JSON.stringify({ ...raw, source: 'scihub' }))).toBeNull();
  });
});

describe('money and countries', () => {
  const rates: Rates = { base: 'EUR', date: '2026-11-12', rates: { USD: 1.1, XAF: 655.957, GBP: 0.85, AUD: 1.7 }, pegged: ['XAF'] };
  test('converts through the base currency', () => {
    expect(convert(1, 'EUR', 'XAF', rates)).toBeCloseTo(655.957, 6);
    expect(convert(655.957, 'XAF', 'EUR', rates)).toBeCloseTo(1, 9);
    expect(convert(110, 'USD', 'GBP', rates)).toBeCloseTo(85, 9);
    expect(convert(1, 'EUR', 'ZZZ', rates)).toBeNull();
    expect(convert(Number.NaN, 'EUR', 'USD', rates)).toBeNull();
  });
  test('the franc CFA comes first in the list', () => {
    const codes = currencyCodes(rates);
    expect(codes[0]).toBe('XAF');
    expect(codes).toContain('AUD');
    expect(new Set(codes).size).toBe(codes.length);
  });
  test('money is written with spaces between the thousands', () => {
    expect(money(1234567.5)).toBe('1 234 567.50');
    expect(money(1000)).toBe('1 000');
    expect(money(0.0015)).toBe('0.0015');
  });
  const row = (code: string, name: string, african: boolean, capital = ''): CountryRow => ({ code, name, region: '', capital, flag: '', african });
  const rows = [row('FR', 'France', false, 'Paris'), row('NG', 'Nigeria', true, 'Abuja'), row('CM', 'Cameroon', true, 'Yaoundé'), row('GH', 'Ghana', true, 'Accra')];
  test('Cameroon first, then Africa, then the rest', () => {
    expect(orderCountries(rows).map((r) => r.code)).toEqual(['CM', 'GH', 'NG', 'FR']);
  });
  test('search by name, capital or code; Africa only', () => {
    expect(filterCountries(rows, 'yaou', false).map((r) => r.code)).toEqual(['CM']);
    expect(filterCountries(rows, 'fr', true)).toEqual([]);
    expect(filterCountries(rows, '', true)).toHaveLength(3);
  });
});

describe('quiz', () => {
  test('marking counts only the right answers; no answer is wrong', () => {
    expect(markQuiz([{ answer: 0 }, { answer: 2 }, { answer: 1 }], [0, null, 3])).toEqual({ correct: 1, total: 3 });
  });
  test('the one source today is trivia, and says it is not an exam', () => {
    expect(QUIZ_SOURCES).toHaveLength(1);
    expect(QUIZ_SOURCES[0].official).toBe(false);
  });
  test('scores are kept, newest first, and summarised', () => {
    useEduStore.setState({ quizzes: [] });
    const base = { topic: 'science', level: 'easy', kind: 'multiple', seconds: 60, timed: false };
    useEduStore.getState().addQuiz({ ...base, total: 10, correct: 5 }, 1000);
    useEduStore.getState().addQuiz({ ...base, total: 10, correct: 9 }, 2000);
    const { quizzes } = useEduStore.getState();
    expect(quizzes.map((q) => q.correct)).toEqual([9, 5]);
    expect(quizSummary(quizzes)).toEqual({ taken: 2, best: 0.9, average: 0.7 });
    expect(quizSummary([])).toEqual({ taken: 0, best: 0, average: 0 });
  });
  test('saving a book twice removes it', () => {
    useEduStore.setState({ books: [] });
    const book = { id: '84', source: 'gutenberg' } as Book;
    useEduStore.getState().toggleBook(book);
    expect(isBookSaved(useEduStore.getState().books, book)).toBe(true);
    useEduStore.getState().toggleBook(book);
    expect(useEduStore.getState().books).toEqual([]);
  });
});

test('the hub lists the eight areas, each with a page and its sources', () => {
  expect(EXPLORE_SECTIONS).toHaveLength(8);
  for (const section of EXPLORE_SECTIONS) {
    expect(section.href).toMatch(/^\/explore\/[a-z]+$/);
    expect(section.sources.length).toBeGreaterThan(0);
  }
  expect(new Set(EXPLORE_SECTIONS.map((s) => s.href)).size).toBe(8);
});

test('admin: every status has a look, and times read plainly', () => {
  expect(Object.keys(STATUS_LOOK)).toHaveLength(7);
  expect(ago(null)).toBe('never');
  expect(ago(1000, 1000 + 20 * 1000)).toBe('just now');
  expect(ago(0 + 1, 1 + 5 * 60000)).toBe('5 min ago');
  expect(ago(1, 1 + 3 * 3600000)).toBe('3 h ago');
});
