import { describe, expect, it } from '@jest/globals';

import { CHALLENGES } from '@/studytools/code/challenges';
import { EXAMPLES } from '@/studytools/code/examples';
import { AUTHORED_QUESTIONS, allQuestions, questionIn } from '@/studytools/code/predict';
import { CHALLENGE_TOPIC_LIST } from '@/studytools/code/topics';
import { challengeIn, codeTopic, exampleIn } from '@/studytools/code/words';
import { findElements, findFormulas } from '@/studytools/find';
import { elementsIn, formulasIn } from '@/studytools/words';
import { CODE_TOPICS_FR, EXAMPLES_FR, PREDICT_FR, TASKS_FR } from '@/studytools/fr/code';

/** A French-speaking student gets the coding tasks, examples and questions in French. */
describe('BoshPlus Codes in French', () => {
  it('has every task, with a title, a brief and a hint', () => {
    expect(CHALLENGES.filter((c) => TASKS_FR[c.id] === undefined).map((c) => c.id)).toEqual([]);
    for (const c of CHALLENGES) {
      const f = challengeIn(c, 'fr');
      expect(f.brief).not.toBe(c.brief);
      expect(f.hint).not.toBe(c.hint);
      // The code is the same: only the words change.
      expect(f.solution).toBe(c.solution);
      // Any function the English brief names is named in the French one.
      for (const name of c.brief.match(/\b[A-Za-z_]\w*\(/g) ?? []) expect(f.brief).toContain(name);
    }
  });

  it('has every topic, example and written question', () => {
    // SQL’s own words (SELECT, GROUP BY) are the same in every language.
    expect([...new Set(CHALLENGES.map((c) => c.topic)), ...CHALLENGE_TOPIC_LIST.map((x) => x.name)].filter((x) => !/^[A-Z ,]+$/.test(x) && CODE_TOPICS_FR[x] === undefined && codeTopic(x, 'fr') === x)).toEqual([]);
    expect(EXAMPLES.filter((e) => EXAMPLES_FR[e.id] === undefined).map((e) => e.id)).toEqual([]);
    expect(EXAMPLES.filter((e) => exampleIn(e, 'fr').about === e.about).map((e) => e.id)).toEqual([]);
    expect(AUTHORED_QUESTIONS.filter((q) => PREDICT_FR[q.id] === undefined).map((q) => q.id)).toEqual([]);
  });

  it('keeps every question answerable: the same answer, its reason in French', () => {
    for (const q of allQuestions()) {
      const f = questionIn(q, 'fr');
      expect(f.options).toHaveLength(q.options.length);
      expect(f.answer).toBe(q.answer);
      expect(f.explanation).not.toBe(q.explanation);
      expect(f.prompt).not.toBe(q.prompt);
    }
  });
});

describe('searching in French', () => {
  it('finds an element and a formula by their French words, with or without the accents', () => {
    expect(findElements('helium', elementsIn('fr'))[0].number).toBe(2);
    expect(findElements('hélium', elementsIn('fr'))[0].number).toBe(2);
    expect(findElements('fer', elementsIn('fr'))[0].number).toBe(26);
    const names = findFormulas({ query: 'energie' }, formulasIn('fr')).map((f) => f.name);
    expect(names.length).toBeGreaterThan(0);
    expect(findFormulas({ query: 'énergie' }, formulasIn('fr')).map((f) => f.name)).toEqual(names);
    expect(formulasIn('fr')).toContain(findFormulas({ query: 'energie' }, formulasIn('fr'))[0]);
  });
});
