import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { CommunityError, type CommunityApi, type FeedPage, type ForumPost } from '@/community/api';
import { useForumSignal } from '@/community/signal';
import { useDebounced, useFeed } from '@/community/useFeed';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const post = (id: string, over: Partial<ForumPost> = {}): ForumPost => ({
  id,
  authorName: 'Ada',
  authorLevel: 3,
  topic: 'general',
  title: `Question ${id}`,
  body: '',
  likes: 0,
  replies: 0,
  solved: false,
  solvedReplyId: null,
  createdAt: '2026-10-09T10:00:00Z',
  liked: false,
  mine: false,
  ...over,
});

type FeedFn = CommunityApi['feed'];
const apiWith = (feed: FeedFn): CommunityApi => ({ feed }) as unknown as CommunityApi;

const mounted: ReactTestRenderer[] = [];

/** Renders the hook and keeps its latest value in `out.current`. */
function mount(api: CommunityApi, path: 'GCE_AL' | 'HND' = 'GCE_AL', topic = 'all', query = '') {
  const out: { current: ReturnType<typeof useFeed> } = { current: undefined as never };
  function Probe(props: { topic: string; query: string }) {
    out.current = useFeed(path, props.topic, props.query, api);
    return null;
  }
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(<Probe topic={topic} query={query} />);
  });
  mounted.push(renderer);
  const rerender = (nextTopic: string, nextQuery = '') =>
    act(() => {
      renderer.update(<Probe topic={nextTopic} query={nextQuery} />);
    });
  return { out, rerender, unmount: () => act(() => renderer.unmount()) };
}

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

afterEach(() => {
  // The refresh signal is shared, so a feed left mounted would answer the next test's bump.
  act(() => mounted.splice(0).forEach((r) => r.unmount()));
  useForumSignal.setState({ version: 0 });
});

describe('useFeed', () => {
  it('is loading, then shows the first page', async () => {
    const d = deferred<FeedPage>();
    const feed = jest.fn<FeedFn>(() => d.promise);
    const { out } = mount(apiWith(feed));
    expect(out.current.status).toBe('loading');
    expect(feed).toHaveBeenCalledWith({ path: 'GCE_AL', topic: 'all', q: '' });
    d.resolve({ posts: [post('a'), post('b')], next: null });
    await flush();
    expect(out.current.status).toBe('ready');
    expect(out.current.posts.map((p) => p.id)).toEqual(['a', 'b']);
    expect(out.current.hasMore).toBe(false);
  });

  it('shows an error that can be retried, and loads again from the start on retry', async () => {
    const feed = jest.fn<FeedFn>().mockRejectedValueOnce(new CommunityError(0, 'offline', 'No connection.')).mockResolvedValueOnce({ posts: [post('a')], next: null });
    const { out } = mount(apiWith(feed));
    await flush();
    expect(out.current.status).toBe('error');
    expect(out.current.error?.message).toBe('No connection.');
    act(() => out.current.reload());
    expect(out.current.status).toBe('loading');
    await flush();
    expect(out.current.status).toBe('ready');
    expect(out.current.posts).toHaveLength(1);
  });

  it('starts over when the topic or search changes, and ignores a slow answer for the old choice', async () => {
    const slow = deferred<FeedPage>();
    const feed = jest.fn<FeedFn>(async ({ topic }) => (topic === 'all' ? slow.promise : { posts: [post('physics')], next: null }));
    const { out, rerender } = mount(apiWith(feed));
    rerender('al-physics');
    await flush();
    expect(out.current.posts.map((p) => p.id)).toEqual(['physics']);
    slow.resolve({ posts: [post('stale')], next: null });
    await flush();
    expect(out.current.posts.map((p) => p.id)).toEqual(['physics']);
    rerender('al-physics', 'gravity');
    expect(out.current.status).toBe('loading');
    expect(out.current.posts).toEqual([]);
    await flush();
    expect(out.current.status).toBe('ready');
  });

  it('adds the next page without repeating a post, and keeps the list if "show more" fails', async () => {
    const feed = jest
      .fn<FeedFn>()
      .mockResolvedValueOnce({ posts: [post('a'), post('b')], next: '2026-10-09T09:00:00.000Z' })
      .mockRejectedValueOnce(new CommunityError(0, 'offline', 'No connection.'))
      .mockResolvedValueOnce({ posts: [post('b'), post('c')], next: null });
    const { out } = mount(apiWith(feed));
    await flush();
    expect(out.current.hasMore).toBe(true);

    await act(async () => { await out.current.loadMore(); });
    expect(out.current.moreFailed).toBe(true);
    expect(out.current.posts.map((p) => p.id)).toEqual(['a', 'b']);
    expect(feed).toHaveBeenLastCalledWith({ path: 'GCE_AL', topic: 'all', q: '', before: '2026-10-09T09:00:00.000Z' });

    await act(async () => { await out.current.loadMore(); });
    expect(out.current.posts.map((p) => p.id)).toEqual(['a', 'b', 'c']);
    expect(out.current.hasMore).toBe(false);
    expect(out.current.moreFailed).toBe(false);
  });

  it('changes one post in place', async () => {
    const feed = jest.fn<FeedFn>().mockResolvedValue({ posts: [post('a'), post('b')], next: null });
    const { out } = mount(apiWith(feed));
    await flush();
    act(() => out.current.patch('b', { liked: true, likes: 1 }));
    expect(out.current.posts.map((p) => [p.id, p.likes])).toEqual([['a', 0], ['b', 1]]);
  });

  it('reloads quietly when the forum changes, keeping the posts on screen meanwhile', async () => {
    const second = deferred<FeedPage>();
    const feed = jest.fn<FeedFn>().mockResolvedValueOnce({ posts: [post('a')], next: null }).mockReturnValueOnce(second.promise);
    const { out } = mount(apiWith(feed));
    await flush();
    act(() => useForumSignal.getState().bump());
    expect(feed).toHaveBeenCalledTimes(2);
    expect(out.current.status).toBe('ready');
    expect(out.current.posts.map((p) => p.id)).toEqual(['a']);
    second.resolve({ posts: [post('new'), post('a')], next: null });
    await flush();
    expect(out.current.posts.map((p) => p.id)).toEqual(['new', 'a']);
  });

  it('keeps the posts when a quiet reload fails', async () => {
    const feed = jest.fn<FeedFn>().mockResolvedValueOnce({ posts: [post('a')], next: null }).mockRejectedValueOnce(new CommunityError(0, 'offline', 'No connection.'));
    const { out } = mount(apiWith(feed));
    await flush();
    act(() => useForumSignal.getState().bump());
    await flush();
    expect(out.current.status).toBe('ready');
    expect(out.current.posts).toHaveLength(1);
  });

  it('does not reload for a change that happened before it was shown', async () => {
    useForumSignal.setState({ version: 5 });
    const feed = jest.fn<FeedFn>().mockResolvedValue({ posts: [], next: null });
    mount(apiWith(feed));
    await flush();
    expect(feed).toHaveBeenCalledTimes(1);
  });
});

describe('useDebounced', () => {
  it('follows a value only after it has stopped changing', () => {
    jest.useFakeTimers();
    let latest = '';
    function Probe({ value }: { value: string }) {
      latest = useDebounced(value, 300);
      return null;
    }
    let renderer!: ReactTestRenderer;
    act(() => { renderer = create(<Probe value="a" />); });
    act(() => renderer.update(<Probe value="ab" />));
    act(() => { jest.advanceTimersByTime(200); });
    act(() => renderer.update(<Probe value="abc" />));
    act(() => { jest.advanceTimersByTime(200); });
    expect(latest).toBe('a');
    act(() => { jest.advanceTimersByTime(150); });
    expect(latest).toBe('abc');
    jest.useRealTimers();
  });
});
