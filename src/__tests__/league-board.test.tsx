import { describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { CommunityError } from '@/community/api';
import type { LeagueApi, LeagueBoard } from '@/league/api';
import { useBoard } from '@/league/useBoard';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const week = { number: 41, from: '2026-10-05', to: '2026-10-11', endsAt: '2026-10-11T23:00:00.000Z' };
const boardOf = (names: string[]): LeagueBoard => ({ week, total: names.length, rows: names.map((name, i) => ({ rank: i + 1, name, level: 1, xp: 100 - i, mine: false })), you: null });
type BoardFn = LeagueApi['board'];

function mount(board: BoardFn, path: 'GCE_AL' | 'HND' = 'GCE_AL') {
  const out: { current: ReturnType<typeof useBoard> } = { current: undefined as never };
  const api: LeagueApi = { board };
  function Probe({ p }: { p: 'GCE_AL' | 'HND' }) {
    out.current = useBoard(p, api);
    return null;
  }
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<Probe p={path} />);
  });
  return { out, rerender: (p: 'GCE_AL' | 'HND') => act(() => r.update(<Probe p={p} />)), unmount: () => act(() => r.unmount()) };
}
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

describe('useBoard', () => {
  it('is loading, then shows the board', async () => {
    const board = jest.fn<BoardFn>().mockResolvedValue(boardOf(['Ben', 'Ada']));
    const { out, unmount } = mount(board);
    expect(out.current.status).toBe('loading');
    await flush();
    expect(out.current.status).toBe('ready');
    expect(out.current.board?.rows.map((r) => r.name)).toEqual(['Ben', 'Ada']);
    expect(board).toHaveBeenCalledWith('GCE_AL');
    unmount();
  });

  it('shows an error, and starts over with placeholders when retried', async () => {
    const board = jest.fn<BoardFn>().mockRejectedValueOnce(new CommunityError(0, 'offline', 'No connection.')).mockResolvedValueOnce(boardOf(['Ben']));
    const { out, unmount } = mount(board);
    await flush();
    expect(out.current.status).toBe('error');
    expect(out.current.error?.message).toBe('No connection.');
    act(() => out.current.reload());
    expect(out.current.status).toBe('loading');
    await flush();
    expect(out.current.status).toBe('ready');
    unmount();
  });

  it('refreshes quietly: the old board stays while the new one loads, and stays if the refresh fails', async () => {
    let finish!: (b: LeagueBoard) => void;
    const board = jest
      .fn<BoardFn>()
      .mockResolvedValueOnce(boardOf(['Ben']))
      .mockReturnValueOnce(new Promise<LeagueBoard>((resolve) => (finish = resolve)))
      .mockRejectedValueOnce(new CommunityError(0, 'offline', 'No connection.'));
    const { out, unmount } = mount(board);
    await flush();
    act(() => out.current.refresh());
    expect(out.current.status).toBe('ready');
    expect(out.current.board?.rows.map((r) => r.name)).toEqual(['Ben']);
    finish(boardOf(['Ada', 'Ben']));
    await flush();
    expect(out.current.board?.rows.map((r) => r.name)).toEqual(['Ada', 'Ben']);
    act(() => out.current.refresh());
    await flush();
    expect(out.current.status).toBe('ready');
    expect(out.current.board?.rows).toHaveLength(2);
    unmount();
  });

  it('shows loading at once for another course, and ignores a slow answer for the old one', async () => {
    let slow!: (b: LeagueBoard) => void;
    const board = jest.fn<BoardFn>(async (p) => (p === 'GCE_AL' ? new Promise<LeagueBoard>((resolve) => (slow = resolve)) : boardOf(['Hana'])));
    const { out, rerender, unmount } = mount(board, 'GCE_AL');
    rerender('HND');
    expect(out.current.status).toBe('loading');
    await flush();
    expect(out.current.board?.rows[0].name).toBe('Hana');
    slow(boardOf(['Stale']));
    await flush();
    expect(out.current.board?.rows[0].name).toBe('Hana');
    unmount();
  });
});
