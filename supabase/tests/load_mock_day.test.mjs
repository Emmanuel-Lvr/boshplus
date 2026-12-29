// The Mock Exam Day loader's check of a file (scripts/backend/load-mock-day.mjs). Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'node:test';

import { checkDay } from '../../scripts/backend/load-mock-day.mjs';

const example = () => JSON.parse(readFileSync(new URL('../../docs/mock-exam-day.example.json', import.meta.url), 'utf8'));

it('accepts the example', () => assert.deepEqual(checkDay(example()), []));

it('does not open a day no teacher checked, and names each mistake', () => {
  assert.match(checkDay({ ...example(), status: 'open' }).join(), /teachers checked/);
  const d = example();
  d.papers[0].questions.push({ prompt: 'x?', options: ['1', '1'], correct: 2, topic: '' });
  d.papers.push({ ...d.papers[0], subject: 'Physics', startsAt: '2027-04-10T10:00:00+01:00' });
  const all = checkDay(d).join('\n');
  for (const part of [/question 2: two answers are the same/, /question 2: "correct"/, /question 2: "topic"/, /Mathematics is not over when Physics starts/]) assert.match(all, part);
  assert.match(checkDay({ ...example(), resultsAt: '2027-04-10T11:00:00+01:00' }).join(), /resultsAt/);
  assert.match(checkDay({}).join(), /papers/);
});
