import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { VideoCard } from '@/components/lesson/VideoCard';
import { findLesson } from '@/content';
import { embedUrl, isYouTubeId, LESSON_VIDEOS, thumbnailUrl, videosFor, watchUrl } from '@/content/videos';

jest.mock('react-native-webview', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { WebView: (props: object) => <View testID="webview" {...props} /> };
});
jest.mock('expo-image', () => ({ Image: () => null }));

const mounted: ReactTestRenderer[] = [];
afterEach(() => {
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
  delete LESSON_VIDEOS['demo'];
});
const textOf = (n: ReactTestInstance | string): string => (typeof n === 'string' ? n : n.children.map(textOf).join(''));

describe('lesson video data', () => {
  it('accepts only real-looking YouTube ids', () => {
    expect(isYouTubeId('dQw4w9WgXcQ')).toBe(true);
    for (const bad of ['', 'short', 'dQw4w9WgXcQ1', 'dQw4w9WgX"Q', 'dQw4w9 gXcQ', '../../evil.x']) expect(isYouTubeId(bad)).toBe(false);
  });
  it('builds addresses from the id only', () => {
    expect(embedUrl('dQw4w9WgXcQ')).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?/);
    expect(embedUrl('dQw4w9WgXcQ')).toContain('origin=https%3A%2F%2Fboshplus.app');
    expect(watchUrl('dQw4w9WgXcQ')).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(thumbnailUrl('dQw4w9WgXcQ')).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
  });
  it('returns the videos of a lesson, leaving out bad ids, and none for other lessons', () => {
    LESSON_VIDEOS['demo'] = [{ id: 'dQw4w9WgXcQ', title: 'Good' }, { id: 'bad', title: 'Bad' }];
    expect(videosFor('demo').map((v) => v.title)).toEqual(['Good']);
    expect(videosFor('nothing')).toEqual([]);
  });
});

describe('the videos that ship with the app', () => {
  it('belong to real lessons, have valid ids and are not repeated', () => {
    const ids = new Set<string>();
    for (const [lessonId, videos] of Object.entries(LESSON_VIDEOS)) {
      if (lessonId === 'demo') continue;
      expect(findLesson('GCE_AL', lessonId) ?? findLesson('GCE_OL', lessonId)).toBeTruthy();
      for (const v of videos) {
        expect(isYouTubeId(v.id)).toBe(true);
        expect(v.title.length).toBeGreaterThan(5);
        expect(ids.has(v.id)).toBe(false);
        ids.add(v.id);
      }
    }
    expect(ids.size).toBe(Object.values(LESSON_VIDEOS).flat().length);
    expect(ids.size).toBeGreaterThanOrEqual(11);
  });
});

describe('the video card', () => {
  const render = () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<VideoCard video={{ id: 'dQw4w9WgXcQ', title: 'Powers explained' }} />);
    });
    mounted.push(r);
    return r;
  };

  it('shows a play button and the title, and loads no player until tapped', () => {
    const r = render();
    expect(textOf(r.root)).toContain('Powers explained');
    expect(r.root.findAll((n) => n.props.testID === 'webview')).toHaveLength(0);
  });

  it('plays the video inside the card, only allowing the player address', () => {
    const r = render();
    act(() => r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Play video') && typeof n.props.onPress === 'function')[0].props.onPress());
    const web = r.root.findAll((n) => n.props.testID === 'webview')[0];
    expect(web.props.source.html).toContain(embedUrl('dQw4w9WgXcQ'));
    expect(web.props.source.baseUrl).toBe('https://boshplus.app');
    expect(web.props.onShouldStartLoadWithRequest({ url: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?x=1' })).toBe(true);
    expect(web.props.onShouldStartLoadWithRequest({ url: 'https://evil.example.com/' })).toBe(false);
  });

  it('says so and offers YouTube when the video cannot load', () => {
    const r = render();
    act(() => r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Play video') && typeof n.props.onPress === 'function')[0].props.onPress());
    act(() => r.root.findAll((n) => n.props.testID === 'webview')[0].props.onError());
    expect(textOf(r.root)).toContain('could not load');
    expect(textOf(r.root)).toContain('Open in YouTube');
  });
});
