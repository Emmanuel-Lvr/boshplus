// Loads a Mock Exam Day into the database (docs/mock-exam-day.md).
//
//   node scripts/backend/load-mock-day.mjs my-day.json           checks the file and says what is in it; sends nothing
//   node scripts/backend/load-mock-day.mjs my-day.json --send    loads it (SUPABASE_URL and SUPABASE_SECRET_KEY from .env.local)
import { existsSync, readFileSync } from 'node:fs';

import { parseEnv } from './check-setup.mjs';

const isTime = (v) => typeof v === 'string' && /(Z|[+-]\d{2}:\d{2})$/.test(v) && !Number.isNaN(Date.parse(v));
const text = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;

/** Everything wrong with a day, in plain words; an empty list when it can be loaded. */
export function checkDay(d) {
  const bad = [];
  if (!/^[a-z0-9][a-z0-9-]{2,39}$/.test(d?.id ?? '')) bad.push('"id" must be short, small letters, numbers and dashes, like "al-april-2027".');
  if (!['GCE_OL', 'GCE_AL', 'HND', 'BTS'].includes(d?.path)) bad.push('"path" must be GCE_OL, GCE_AL, HND or BTS.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d?.day ?? '')) bad.push('"day" must be a date like "2027-04-10".');
  if (!isTime(d?.resultsAt)) bad.push('"resultsAt" must be a time with its zone, like "2027-04-11T18:00:00+01:00".');
  if (d?.status === 'open' && !text(d?.checkedBy, 200)) bad.push('A day can only be opened once teachers checked the papers: say who in "checkedBy".');
  if (!Array.isArray(d?.papers) || d.papers.length < 1 || d.papers.length > 10) return [...bad, 'The day needs 1 to 10 "papers".'];
  d.papers.forEach((p, i) => {
    const name = text(p?.subject, 80) ? p.subject : `Paper ${i + 1}`;
    if (!text(p?.subject, 80)) bad.push(`${name}: "subject" is missing.`);
    if (!text(p?.subjectId, 60)) bad.push(`${name}: "subjectId" is missing (the app's id, like "al-math").`);
    if (!isTime(p?.startsAt)) bad.push(`${name}: "startsAt" must be a time with its zone.`);
    if (!Number.isInteger(p?.minutes) || p.minutes < 5 || p.minutes > 240) bad.push(`${name}: "minutes" must be 5 to 240.`);
    if (!Array.isArray(p?.questions) || p.questions.length < 1 || p.questions.length > 120) return bad.push(`${name}: needs 1 to 120 questions.`);
    const seen = new Set();
    p.questions.forEach((q, n) => {
      const at = `${name}, question ${n + 1}`;
      if (!text(q?.prompt, 4000)) bad.push(`${at}: "prompt" is missing.`);
      if (!Array.isArray(q?.options) || q.options.length < 2 || q.options.length > 5 || !q.options.every((o) => text(o, 1000))) return bad.push(`${at}: needs 2 to 5 answers.`);
      if (new Set(q.options.map((o) => o.trim())).size !== q.options.length) bad.push(`${at}: two answers are the same.`);
      if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct >= q.options.length) bad.push(`${at}: "correct" must be the place of the right answer, counting from 0.`);
      if (!text(q.topic, 80)) bad.push(`${at}: "topic" is missing.`);
      if (seen.has(q.prompt)) bad.push(`${at}: the same question is in the paper twice.`);
      seen.add(q.prompt);
    });
  });
  const ends = d.papers.map((p) => Date.parse(p.startsAt) + (p.minutes + (p.arrive ?? 90)) * 60_000);
  if (isTime(d.resultsAt) && Math.max(...ends) > Date.parse(d.resultsAt)) bad.push('"resultsAt" must come after the last answers may arrive (90 minutes after the last paper ends).');
  const sorted = [...d.papers].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  sorted.forEach((p, i) => {
    const before = sorted[i - 1];
    if (before && Date.parse(before.startsAt) + before.minutes * 60_000 > Date.parse(p.startsAt)) bad.push(`${before.subject} is not over when ${p.subject} starts.`);
  });
  return bad;
}

async function main() {
  const [file, flag] = process.argv.slice(2);
  if (!file) throw new Error('Which file? node scripts/backend/load-mock-day.mjs my-day.json');
  const day = JSON.parse(readFileSync(file, 'utf8'));
  const bad = checkDay(day);
  if (bad.length > 0) {
    console.error(`Not ready:\n${bad.map((b) => `  - ${b}`).join('\n')}`);
    process.exit(1);
  }
  console.log(`${day.id}  ${day.path}  ${day.day}  (${day.status ?? 'draft'})`);
  for (const p of day.papers) console.log(`  ${p.subject}: ${p.questions.length} questions, ${p.minutes} min, starts ${p.startsAt}`);
  if (flag !== '--send') return console.log('\nThe file is good. Nothing was sent. Add --send to load it.');
  const env = { ...(existsSync('.env.local') ? parseEnv(readFileSync('.env.local', 'utf8')) : {}), ...process.env };
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) throw new Error('SUPABASE_URL and SUPABASE_SECRET_KEY are not set.');
  const response = await fetch(`${env.SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/rpc/mock_load`, {
    method: 'POST',
    headers: { apikey: env.SUPABASE_SECRET_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ p: day }),
  });
  const answer = await response.json().catch(() => null);
  if (!response.ok) throw new Error(answer?.message ?? `The database answered ${response.status}.`);
  console.log(`\nLoaded: ${answer.papers} papers, ${answer.questions} questions, status ${answer.status}.`);
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
