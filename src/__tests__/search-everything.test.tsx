import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import SearchScreen from '@/app/search';
import { lessonBody, searchEverything, snippetAround } from '@/content/search';
import { courseLessons, getCourses } from '@/content';
import { useAcademicStore } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/components/layout/FlowHeader', () => ({ FlowHeader: () => null }));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ children }: { children?: unknown }) => <>{children as never}</> }));
jest.mock('expo-image', () => ({ Image: () => null }));

describe('searching everything', () => {
  it('finds nothing for an empty or blank query', () => {
    expect(searchEverything('', 'GCE_AL')).toEqual({ lessons: [], units: [], videos: [] });
    expect(searchEverything('   ', 'GCE_AL')).toEqual({ lessons: [], units: [], videos: [] });
  });

  it('finds a lesson by its title, best match first', () => {
    const r = searchEverything('scheduling', 'GCE_AL');
    expect(r.lessons[0].ref.lesson.id).toBe('cs-al-2-2');
    expect(r.lessons[0].snippet).toBeUndefined();
  });

  it('finds a lesson by what it teaches, with a snippet that holds the word', () => {
    const r = searchEverything('quantum', 'GCE_AL');
    const hit = r.lessons.find((h) => h.ref.lesson.id === 'cs-al-2-2');
    expect(hit).toBeTruthy();
    expect(hit?.snippet?.toLowerCase()).toContain('quantum');
  });

  it('needs every word, ignores capitals and accents', () => {
    expect(searchEverything('DIFFERENTIATING powers', 'GCE_AL').lessons.map((h) => h.ref.lesson.id)).toContain('maths-al-3-1');
    expect(searchEverything('differentiating zebra', 'GCE_AL').lessons).toEqual([]);
    expect(searchEverything('Différentiating', 'GCE_AL').lessons.length).toBeGreaterThan(0);
  });

  it('finds topics (units) and videos', () => {
    const r = searchEverything('network', 'GCE_AL');
    expect(r.units.some((u) => u.unitId === 'cs-al-3')).toBe(true);
    const v = searchEverything('topologies', 'GCE_AL').videos;
    expect(v.length).toBeGreaterThan(0);
    expect(v[0].youtubeId).toHaveLength(11);
    expect(v[0].lesson.lesson.id).toBeTruthy();
  });

  it('only searches the student’s own path', () => {
    expect(searchEverything('differentiating', 'GCE_OL').lessons).toEqual([]);
    expect(searchEverything('mail merge', 'GCE_OL').lessons[0].ref.lesson.id).toBe('cs-ol-3-2');
    expect(searchEverything('mail merge', 'HND').lessons).toEqual([]);
  });

  it('limits each group', () => {
    const r = searchEverything('a', 'GCE_AL');
    expect(r.lessons.length).toBeLessThanOrEqual(20);
  });

  it('reads the body of every lesson without crashing', () => {
    for (const course of getCourses('GCE_AL').concat(getCourses('GCE_OL'))) for (const l of courseLessons(course)) expect(lessonBody(l).length).toBeGreaterThan(50);
  });

  it('cuts a snippet around the word', () => {
    const text = `${'word '.repeat(40)}needle ${'more '.repeat(40)}`;
    const s = snippetAround(text, ['needle']);
    expect(s).toContain('needle');
    expect(s?.startsWith('…')).toBe(true);
    expect(s?.endsWith('…')).toBe(true);
    expect(snippetAround('nothing here', ['zzz'])).toBeUndefined();
  });
});

describe('the search screen', () => {
  const mounted: ReactTestRenderer[] = [];
  const textOf = (n: ReactTestInstance | string): string => (typeof n === 'string' ? n : n.children.map(textOf).join(''));
  beforeEach(() => {
    mockPush.mockClear();
    useSettingsStore.setState({ language: 'en' });
    useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-cs'] });
  });
  afterEach(() => mounted.splice(0).forEach((r) => act(() => r.unmount())));
  const render = () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<SearchScreen />);
    });
    mounted.push(r);
    return r;
  };
  const type = (r: ReactTestRenderer, text: string) => act(() => r.root.findAll((n) => typeof n.props.onChangeText === 'function')[0].props.onChangeText(text));

  it('shows a hint first, then results, then a message when nothing matches', () => {
    const r = render();
    expect(textOf(r.root)).toContain('Type a word');
    type(r, 'scheduling');
    expect(textOf(r.root)).toContain('Lessons');
    expect(textOf(r.root)).toContain('Processes and CPU Scheduling');
    type(r, 'zzzzqqq');
    expect(textOf(r.root)).toContain('Nothing found for "zzzzqqq"');
  });

  it('opens a lesson, a topic and a video’s lesson when tapped', () => {
    const r = render();
    type(r, 'network');
    const press = (label: string) => act(() => r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(label) && typeof n.props.onPress === 'function')[0].props.onPress());
    press('Networks, Topologies and Devices');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/lesson', params: { id: 'cs-al-3-1' } });
    press('Computer Networks, Data Communication and Security');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/learn', params: { unit: 'cs-al-3' } });
    type(r, 'topologies');
    press('Network topologies');
    expect(mockPush.mock.calls.at(-1)?.[0]).toMatchObject({ pathname: '/lesson' });
  });

  it('clears the box', () => {
    const r = render();
    type(r, 'binary');
    act(() => r.root.findAll((n) => n.props.accessibilityLabel === 'Clear search')[0].props.onPress());
    expect(textOf(r.root)).toContain('Type a word');
  });

  it('is in French', () => {
    useSettingsStore.setState({ language: 'fr' });
    const r = render();
    expect(textOf(r.root)).toContain('Écris un mot');
  });
});
