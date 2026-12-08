import { beforeEach, describe, expect, it } from '@jest/globals';

import icons from '@/components/ui/material-symbols.json';
import { useStudyToolsStore } from '@/studytools/store';
import { filterTools, getTool, TOOL_CATEGORIES, TOOLS } from '@/studytools/tools';

describe('the tool list', () => {
  it('has the nine tools, each with a route, icon, description and category', () => {
    expect(TOOLS.map((t) => t.id)).toEqual(['calculator', 'periodic-table', 'unit-converter', 'formulas', 'graph', 'chemistry', 'code', 'room', 'practical']);
    const known = icons as Record<string, number>;
    for (const tool of TOOLS) {
      expect(known[tool.icon]).toBeDefined();
      expect(tool.href).toMatch(/^\/study-tools\/[a-z-]+$/);
      expect(tool.description.length).toBeGreaterThan(10);
      expect(tool.categories.length).toBeGreaterThan(0);
    }
    expect(new Set(TOOLS.map((t) => t.href)).size).toBe(9);
    expect(TOOLS.map((t) => t.description)).toEqual([
      'Solve calculations with advanced mathematical functions.',
      'Explore all 118 chemical elements.',
      'Convert scientific and everyday units.',
      'Find essential formulas for your subjects.',
      'Visualize mathematical functions.',
      'Calculate molar masses, moles, and balance equations.',
      'Write and run code, and build web pages.',
      'Quiz battles with students anywhere, or focus together on a shared timer.',
      'Practise the GCE practical exam: titrations, reading apparatus, results tables, ion tests and circuits.',
    ]);
    expect(TOOL_CATEGORIES.map((c) => c.label)).toEqual(['All', 'Mathematics', 'Chemistry', 'Physics', 'Engineering', 'Coding', 'General']);
  });

  it('filters by category immediately', () => {
    expect(filterTools({ category: 'all' })).toHaveLength(9);
    expect(filterTools({ category: 'chemistry' }).map((t) => t.id)).toEqual(['periodic-table', 'formulas', 'chemistry', 'practical']);
    expect(filterTools({ category: 'mathematics' }).map((t) => t.id)).toEqual(['calculator', 'formulas', 'graph']);
    expect(filterTools({ category: 'physics' }).map((t) => t.id)).toEqual(['unit-converter', 'formulas', 'practical']);
    expect(filterTools({ category: 'engineering' }).map((t) => t.id)).toEqual(['unit-converter', 'formulas']);
    expect(filterTools({ category: 'coding' }).map((t) => t.id)).toEqual(['code']);
    expect(filterTools({ category: 'general' }).map((t) => t.id)).toEqual(['calculator', 'unit-converter', 'room']);
  });

  it('searches names, descriptions, categories and keywords', () => {
    expect(filterTools({ query: 'calculator' }).map((t) => t.id)).toEqual(['calculator']);
    expect(filterTools({ query: 'GRAPH' }).map((t) => t.id)).toEqual(['graph']);
    expect(filterTools({ query: 'molar' }).map((t) => t.id)).toEqual(['chemistry']);
    expect(filterTools({ query: 'celsius' }).map((t) => t.id)).toEqual(['unit-converter']);
    expect(filterTools({ query: 'newton' }).map((t) => t.id)).toEqual(['formulas']);
    expect(filterTools({ query: 'element' }).map((t) => t.id)).toEqual(['periodic-table']);
    expect(filterTools({ query: 'chemistry' }).map((t) => t.id)).toEqual(expect.arrayContaining(['chemistry', 'periodic-table']));
    expect(filterTools({ query: 'python' }).map((t) => t.id)).toEqual(['code']);
    expect(filterTools({ query: 'zzzz' })).toEqual([]);
    expect(filterTools({ query: '   ' })).toHaveLength(9);
  });

  it('combines a search with a category', () => {
    expect(filterTools({ query: 'convert', category: 'chemistry' })).toEqual([]);
    expect(filterTools({ query: 'convert', category: 'physics' }).map((t) => t.id)).toEqual(['unit-converter']);
  });

  it('finds a tool by id', () => {
    expect(getTool('graph')?.title).toBe('Graph Plotter');
    expect(getTool('x')).toBeUndefined();
  });
});

describe('what the tools remember', () => {
  beforeEach(() => useStudyToolsStore.getState().reset());

  it('favourite tools toggle', () => {
    const s = useStudyToolsStore.getState();
    s.toggleFavoriteTool('graph');
    s.toggleFavoriteTool('calculator');
    expect(useStudyToolsStore.getState().favoriteTools).toEqual(['graph', 'calculator']);
    useStudyToolsStore.getState().toggleFavoriteTool('graph');
    expect(useStudyToolsStore.getState().favoriteTools).toEqual(['calculator']);
  });

  it('recent tools: newest first, no repeats, at most four', () => {
    for (const id of ['calculator', 'graph', 'formulas', 'chemistry', 'graph', 'periodic-table'] as const) useStudyToolsStore.getState().markToolUsed(id);
    expect(useStudyToolsStore.getState().recentTools).toEqual(['periodic-table', 'graph', 'chemistry', 'formulas']);
  });

  it('calculation history: newest first, no repeats in a row, capped, clearable', () => {
    const s = () => useStudyToolsStore.getState();
    s().addHistory('2+2', 4);
    s().addHistory('2+2', 4);
    s().addHistory('3×3', 9);
    expect(s().history.map((h) => h.expression)).toEqual(['3×3', '2+2']);
    for (let i = 0; i < 80; i += 1) s().addHistory(`${i}+1`, i + 1);
    expect(s().history).toHaveLength(50);
    expect(s().history[0].expression).toBe('79+1');
    expect(new Set(s().history.map((h) => h.id)).size).toBe(50);
    s().clearHistory();
    expect(s().history).toEqual([]);
  });

  it('keeps the exact result so a reused answer is not a rounded one', () => {
    useStudyToolsStore.getState().addHistory('0.1+0.2', 0.1 + 0.2);
    expect(useStudyToolsStore.getState().history[0].result).toBe(0.30000000000000004);
  });

  it('recent and saved conversions', () => {
    const s = () => useStudyToolsStore.getState();
    const km = { category: 'length', quantity: 'length', from: 'km', to: 'mi', input: '5' };
    s().addRecentConversion(km);
    s().addRecentConversion({ ...km, input: '10' });
    s().addRecentConversion(km);
    expect(s().recentConversions.map((r) => r.input)).toEqual(['5', '10']);
    s().toggleFavoriteConversion(km);
    expect(s().favoriteConversions).toHaveLength(1);
    // Saved conversions are the pair of units, not the number typed.
    s().toggleFavoriteConversion({ ...km, input: '99' });
    expect(s().favoriteConversions).toHaveLength(0);
    for (let i = 0; i < 30; i += 1) s().addRecentConversion({ ...km, input: String(i) });
    expect(s().recentConversions).toHaveLength(10);
  });

  it('angle modes persist and default to degrees (calculator) and radians (graph)', () => {
    expect(useStudyToolsStore.getState().calcAngle).toBe('deg');
    expect(useStudyToolsStore.getState().calcMode).toBe('basic');
    expect(useStudyToolsStore.getState().graphAngle).toBe('rad');
    useStudyToolsStore.getState().setCalcAngle('rad');
    expect(useStudyToolsStore.getState().calcAngle).toBe('rad');
    useStudyToolsStore.getState().reset();
    expect(useStudyToolsStore.getState().calcAngle).toBe('deg');
  });
});
