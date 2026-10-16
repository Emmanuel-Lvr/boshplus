/** @jest-environment node */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { paperCount, toChosen, useHndSelection } from '@/hnd/selection';
import { shapeQuestion, signFigures } from '@/server/hnd';

// SYNTHETIC test data.

const q = (n: number, examId = 'hnd_2099_a_01') =>
  shapeQuestion({ id: `${examId}__q${n}`, exam_id: examId, question_number: String(n), label: `${n}.`, question_text: `Question ${n}\nsecond line`, subquestions: [] });

describe('the HND selection', () => {
  beforeEach(() => useHndSelection.getState().clear());

  it('ticks and unticks, keeps the order picked, and moves a question up', () => {
    const s = useHndSelection.getState();
    s.toggle(toChosen(q(1), { subject: 'Digital Electronics', year: 2099 }));
    s.toggle(toChosen(q(2), { subject: 'Digital Electronics', year: 2099 }));
    s.toggle(toChosen(q(3, 'hnd_2098_b_01'), { subject: 'French Language', year: 2098 }));
    expect(useHndSelection.getState().chosen.map((c) => c.number)).toEqual(['1', '2', '3']);
    expect(useHndSelection.getState().chosen[0]).toMatchObject({ preview: 'Question 1', source: 'Digital Electronics 2099' });
    expect(paperCount(useHndSelection.getState().chosen)).toBe(2);
    useHndSelection.getState().moveUp('hnd_2098_b_01__q3');
    expect(useHndSelection.getState().chosen.map((c) => c.number)).toEqual(['1', '3', '2']);
    s.toggle(toChosen(q(1), { subject: 'Digital Electronics', year: 2099 }));
    expect(useHndSelection.getState().chosen.map((c) => c.number)).toEqual(['3', '2']);
  });

  it('stops at 100 questions', () => {
    const s = useHndSelection.getState();
    for (let i = 1; i <= 100; i++) expect(s.toggle(toChosen(q(i), { subject: 'X', year: 2099 }))).toBe(true);
    expect(s.toggle(toChosen(q(101), { subject: 'X', year: 2099 }))).toBe(false);
    expect(useHndSelection.getState().chosen).toHaveLength(100);
  });
});

describe('figure links', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });
  const config = { url: 'https://db.example.test', key: 'sb_secret_x' };

  it('signs only real asset paths and attaches the links to the right figures', async () => {
    const calls: any[] = [];
    global.fetch = jest.fn(async (url: any, init: any) => {
      calls.push({ url, body: JSON.parse(init.body) });
      return Response.json([{ path: 'assets/hnd_e/a1.png', signedURL: '/object/sign/hnd/assets/hnd_e/a1.png?token=t', error: null }]);
    }) as never;
    const urls = await signFigures(
      [
        { id: 'a1', path: 'assets/hnd_e/a1.png' },
        { id: 'bad', path: '../../sources/doc.pdf' },
      ],
      config,
    );
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://db.example.test/storage/v1/object/sign/hnd');
    expect(calls[0].body).toEqual({ expiresIn: 3600, paths: ['assets/hnd_e/a1.png'] });
    expect(urls.get('a1')).toBe('https://db.example.test/storage/v1/object/sign/hnd/assets/hnd_e/a1.png?token=t');
    const shaped = shapeQuestion({ id: 'x', diagrams: [{ asset_id: 'a1', caption: 'Figure 1' }, { asset_id: 'a2' }], subquestions: [] }, undefined, urls);
    expect(shaped.figures).toBe(2);
    expect(shaped.figureImages).toEqual([{ url: urls.get('a1'), caption: 'Figure 1' }]);
  });

  it('gives no links (and no error) when storage cannot be reached', async () => {
    global.fetch = jest.fn(async () => {
      throw new Error('down');
    }) as never;
    expect((await signFigures([{ id: 'a1', path: 'assets/hnd_e/a1.png' }], config)).size).toBe(0);
  });
});
