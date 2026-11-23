import { beforeEach, describe, expect, it } from '@jest/globals';

import { circuitVerdict, markCircuit } from '@/lab/circuit';
import { notebookHtml } from '@/lab/notebook';
import { closeTo, fmt2, fmtSci, isTwoDp, parseNumber, sigFigs } from '@/lab/numbers';
import { IONS, ION_ORDER, markQualitative, observationChoices, TESTS } from '@/lab/qualitative';
import { readingOptions, windowStart } from '@/lab/reading';
import { awardLabXp, claimLabChallenge, CHALLENGE_XP, DAILY_XP_CAP, skillPercent, usePracticalStore } from '@/lab/store';
import { concordantSet, flaskLook, markTitration, meanTitre, molesAcid, runOutcome, type Run, type TitrationAnswer } from '@/lab/titration';
import { titrationUncertainty, uncertaintyDrill } from '@/lab/uncertainty';
import { useUserStore } from '@/store/user';

/** A repeatable random sequence. */
const seeded = (seed = 7) => {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
};

const run = (label: Run['label'], initial: number, final: number, initialText = fmt2(initial), finalText = fmt2(final)): Run => ({ label, initial, final, initialText, finalText });

/** The design's titration: rough 24.60, then 24.10, 24.15 and 24.40 (written as 24.4). */
const designAnswer = (over: Partial<TitrationAnswer> = {}): TitrationAnswer => ({
  runs: [run('Rough', 0, 24.6), run('1', 0, 24.1), run('2', 0, 24.15), run('3', 0, 24.4, '0.00', '24.4')],
  chosen: [0, 1],
  meanText: '24.13',
  molesAcidText: '2.413e-3',
  molesAlkaliText: '2.413 x 10^-3',
  concText: '0.0965',
  precautions: ['dropwise'],
  ...over,
});

describe('numbers', () => {
  it('reads what students type, without eval', () => {
    expect(parseNumber('0.0965')).toBeCloseTo(0.0965);
    expect(parseNumber('2.413e-3')).toBeCloseTo(0.002413);
    expect(parseNumber('2.413 × 10⁻³')).toBeCloseTo(0.002413);
    expect(parseNumber('2.413x10^-3')).toBeCloseTo(0.002413);
    expect(parseNumber('24,10')).toBeCloseTo(24.1);
    expect(parseNumber('1+1')).toBeNull();
    expect(parseNumber('alert(1)')).toBeNull();
    expect(parseNumber('')).toBeNull();
  });
  it('knows the 2-decimal-place rule and significant figures', () => {
    expect(isTwoDp('24.10')).toBe(true);
    expect(isTwoDp('0.00')).toBe(true);
    expect(isTwoDp('24.1')).toBe(false);
    expect(isTwoDp('24')).toBe(false);
    expect(sigFigs('6.0')).toBe(2);
    expect(sigFigs('0.0965')).toBe(3);
    expect(sigFigs('6')).toBe(1);
    expect(sigFigs('10')).toBe(2);
    expect(fmtSci(0.002413)).toBe('2.413 × 10⁻³');
    expect(closeTo(0.0966, 0.0965, 0.006)).toBe(true);
  });
});

describe('titration', () => {
  it('stops on the first drop that turns the flask colourless', () => {
    expect(runOutcome(24.05, 24.1)).toBe('early');
    expect(runOutcome(24.1, 24.1)).toBe('perfect');
    expect(runOutcome(24.15, 24.1)).toBe('over');
    expect(flaskLook(20, 24.1)).toMatchObject({ colourless: false, streak: false });
    expect(flaskLook(23.5, 24.1)).toMatchObject({ colourless: false, streak: true });
    expect(flaskLook(24.1, 24.1).colourless).toBe(true);
  });
  it('finds concordant titres within 0.10 cm³ and averages them to 2 dp', () => {
    expect(concordantSet([24.1, 24.15, 24.4])).toEqual([0, 1]);
    expect(concordantSet([24.1, 24.2, 24.15])).toEqual([0, 1, 2]);
    expect(concordantSet([23.0, 24.0, 25.0])).toEqual([]);
    expect(meanTitre([24.1, 24.15])).toBe(24.13);
    expect(molesAcid(24.13)).toBeCloseTo(0.002413);
  });
  it("marks the design's titration 9/11, with the two marks lost explained", () => {
    const m = markTitration(designAnswer());
    expect(m.total).toBe(9);
    expect(m.max).toBe(11);
    expect(m.sections.map((s) => `${s.label} ${s.got}/${s.max}`)).toEqual(['Recording 2/3', 'Concordant titres 2/2', 'Calculation 4/4', 'Precautions 1/2']);
    expect(m.losses).toHaveLength(2);
    expect(m.losses[0]).toContain('24.4');
    expect(m.losses[1]).toContain('white tile');
  });
  it('gives full marks to perfect work', () => {
    const m = markTitration(designAnswer({ runs: [run('Rough', 0.5, 25.1), run('1', 0, 24.1), run('2', 1.2, 25.35), run('3', 0.3, 24.45)], chosen: [0, 1, 2], meanText: '24.13', precautions: ['tile', 'dropwise'] }));
    expect(m.total).toBe(11);
    expect(m.losses).toEqual([]);
  });
  it('carries errors forward: a wrong mean still earns the later steps when they follow from it', () => {
    const m = markTitration(designAnswer({ meanText: '24.50', molesAcidText: '2.45e-3', molesAlkaliText: '0.00245', concText: '0.098' }));
    const calc = m.sections.find((s) => s.id === 'calculation')!;
    expect(calc.got).toBe(3);
    expect(m.working[0].ok).toBe(false);
  });
  it('loses the choice mark for averaging in a titre that is not concordant', () => {
    const m = markTitration(designAnswer({ chosen: [0, 1, 2], meanText: '24.22' }));
    expect(m.sections.find((s) => s.id === 'concordant')!.got).toBe(1);
  });
  it('loses reading marks when a written reading does not match the burette', () => {
    const m = markTitration(designAnswer({ runs: [run('Rough', 0, 24.6), run('1', 0.5, 24.6, '0.50', '24.65'), run('2', 0, 24.15), run('3', 0, 24.4)] }));
    expect(m.sections[0].got).toBe(2);
  });
  it('cancels a precaution mark for a wrong precaution', () => {
    const m = markTitration(designAnswer({ precautions: ['tile', 'rinse-naoh'] }));
    expect(m.sections.find((s) => s.id === 'precautions')!.got).toBe(0);
  });
});

describe('burette reading drill', () => {
  it("offers the design's four readings for 23.45", () => {
    expect(windowStart(23.45)).toBe(23);
    const labels = readingOptions(23.45, seeded()).map((o) => o.label).sort();
    expect(labels).toEqual(['23.40', '23.45', '23.5', '24.55']);
  });
  it('always has exactly one right answer and no repeated labels', () => {
    const rng = seeded(3);
    for (let i = 0; i < 200; i += 1) {
      const v = Math.round((1 + rng() * 48) * 20) / 20;
      const opts = readingOptions(v, rng);
      expect(opts.filter((o) => o.right)).toHaveLength(1);
      expect(new Set(opts.map((o) => o.label)).size).toBe(opts.length);
      const start = windowStart(v);
      expect(v - start).toBeGreaterThanOrEqual(0);
      expect(v - start).toBeLessThanOrEqual(1);
    }
  });
});

describe('qualitative analysis', () => {
  it('uses the textbook results for copper(II)', () => {
    expect(IONS.cu.tests.naohx.obs).toContain('insoluble in excess');
    expect(IONS.cu.tests.nh3x.obs).toContain('deep blue');
    expect(IONS.zn.tests.naohx.ppt).toBeNull();
    expect(IONS.fe3.tests.naoh.obs).toBe('Red-brown precipitate');
  });
  it('offers the right observation among distinct choices for every ion and test', () => {
    for (const ion of ION_ORDER)
      for (const t of TESTS) {
        const c = observationChoices(ion, t.id, seeded());
        expect(c).toContain(IONS[ion].tests[t.id].obs);
        expect(new Set(c).size).toBe(c.length);
        expect(c.length).toBeGreaterThanOrEqual(2);
      }
  });
  it('marks out of 6', () => {
    expect(markQualitative(4, 1, true).total).toBe(6);
    expect(markQualitative(3, 2, true).total).toBe(4);
  });
});

describe('circuit builder', () => {
  it('needs the ammeter in the loop and the voltmeter across R', () => {
    expect(circuitVerdict('V', 'A')).toBe('ok');
    expect(circuitVerdict('A', 'V')).toBe('short');
    expect(circuitVerdict('', 'V')).toBe('noCurrent');
    expect(circuitVerdict('V', '')).toBe('missing');
  });
  it('marks R = V ÷ I and its significant figures', () => {
    const setup = { r: 6, current: 0.25, voltage: 1.5 };
    expect(markCircuit(setup, { ammeter: true, voltmeter: true }, '6.0').total).toBe(4);
    expect(markCircuit(setup, { ammeter: true, voltmeter: true }, '6').total).toBe(3);
    expect(markCircuit(setup, { ammeter: false, voltmeter: true }, '7.5').total).toBe(1);
  });
});

describe('uncertainty', () => {
  it("matches the design's numbers for a 24.13 cm³ titre", () => {
    const u = titrationUncertainty(24.13);
    expect(u.burettePct.toFixed(2)).toBe('0.41');
    expect(u.pipettePct.toFixed(2)).toBe('0.24');
    expect(u.totalPct.toFixed(2)).toBe('0.65');
    expect(u.concentration.toPrecision(3)).toBe('0.0965');
    expect(u.absolute.toPrecision(1)).toBe('0.0006');
  });
  it('builds five questions, each with its answer among the options', () => {
    const drill = uncertaintyDrill(seeded(11));
    expect(drill).toHaveLength(5);
    for (const q of drill) {
      expect(q.options.length).toBeGreaterThanOrEqual(2);
      expect(new Set(q.options).size).toBe(q.options.length);
      expect(q.answer).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('practical store', () => {
  beforeEach(() => {
    usePracticalStore.getState().reset();
    useUserStore.setState({ totalXp: 0 });
  });
  it('gives lab XP to the student, up to a daily cap', () => {
    expect(awardLabXp(30, '2026-11-18')).toBe(30);
    expect(useUserStore.getState().totalXp).toBe(30);
    expect(awardLabXp(500, '2026-11-18')).toBe(DAILY_XP_CAP - 30);
    expect(awardLabXp(10, '2026-11-18')).toBe(0);
    expect(awardLabXp(10, '2026-11-19')).toBe(10);
    expect(usePracticalStore.getState().xpTotal).toBe(DAILY_XP_CAP + 10);
  });
  it('gives the daily challenge once a day', () => {
    expect(claimLabChallenge('2026-11-18')).toBe(CHALLENGE_XP);
    expect(claimLabChallenge('2026-11-18')).toBe(0);
    expect(claimLabChallenge('2026-11-19')).toBe(CHALLENGE_XP);
  });
  it('scores a skill from its latest tries', () => {
    const { recordSkill } = usePracticalStore.getState();
    expect(skillPercent(usePracticalStore.getState().skills.reading)).toBeNull();
    recordSkill('reading', true);
    recordSkill('reading', false);
    expect(skillPercent(usePracticalStore.getState().skills.reading)).toBe(50);
  });
  it('escapes notebook text in the shared PDF', () => {
    usePracticalStore.getState().addEntry({ kind: 'circuit', title: 'Resistance', subject: 'physics', score: 4, max: 4, summary: 'R = 6.0 Ω', details: ['Your answer: <img src=x onerror=alert(1)>'] });
    const html = notebookHtml(usePracticalStore.getState().entries, '<b>Ann</b>');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<b>Ann');
    expect(html).toContain('&lt;img');
  });
});
