import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { SyncScheduler, type RunReason, type RunResult } from '@/sync/scheduler';

const run = jest.fn<(reason: RunReason) => Promise<RunResult>>();

beforeEach(() => {
  jest.useFakeTimers();
  run.mockReset();
  run.mockResolvedValue('ok');
});
afterEach(() => {
  jest.useRealTimers();
});

const wait = (ms: number) => jest.advanceTimersByTimeAsync(ms);

describe('SyncScheduler', () => {
  it('saves a burst of changes once, a few seconds after the first', async () => {
    const s = new SyncScheduler(run, { debounceMs: 5000 });
    for (let i = 0; i < 10; i++) {
      s.changed();
      await wait(300);
    }
    expect(run).not.toHaveBeenCalled(); // 3 s in: still gathering
    await wait(2500);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith('changes');
    await wait(60_000);
    expect(run).toHaveBeenCalledTimes(1);
    s.stop();
  });

  it('checks everything at once when asked, and a full check absorbs a waiting changes-only one', async () => {
    const s = new SyncScheduler(run, { debounceMs: 5000 });
    s.changed();
    s.full();
    await wait(1);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith('full');
    await wait(10_000);
    expect(run).toHaveBeenCalledTimes(1);
    s.stop();
  });

  it('runs one pass at a time, and looks again afterwards if something changed during it', async () => {
    let release!: (r: RunResult) => void;
    run.mockImplementationOnce(() => new Promise<RunResult>((resolve) => (release = resolve)));
    const s = new SyncScheduler(run, { debounceMs: 1000 });
    s.full();
    await wait(1);
    expect(run).toHaveBeenCalledTimes(1);
    s.changed();
    s.full();
    await wait(5000);
    expect(run).toHaveBeenCalledTimes(1); // still waiting for the first
    release('ok');
    await wait(1);
    expect(run).toHaveBeenCalledTimes(2);
    expect(run).toHaveBeenLastCalledWith('full');
    s.stop();
  });

  it('tries again after a failure, waiting longer each time, then settles into every five minutes', async () => {
    run.mockResolvedValue('retry');
    const s = new SyncScheduler(run, { backoffMs: [30_000, 60_000, 120_000, 300_000] });
    s.full();
    await wait(1);
    expect(run).toHaveBeenCalledTimes(1);
    await wait(29_000);
    expect(run).toHaveBeenCalledTimes(1);
    await wait(1_500);
    expect(run).toHaveBeenCalledTimes(2); // after 30 s
    await wait(61_000);
    expect(run).toHaveBeenCalledTimes(3); // 60 s later
    await wait(121_000);
    expect(run).toHaveBeenCalledTimes(4); // 120 s later
    await wait(301_000);
    expect(run).toHaveBeenCalledTimes(5); // 300 s later
    await wait(301_000);
    expect(run).toHaveBeenCalledTimes(6); // and every 300 s from then on
    s.stop();
  });

  it('starts over with short waits once a pass works', async () => {
    run.mockResolvedValueOnce('retry').mockResolvedValueOnce('retry').mockResolvedValue('ok');
    const s = new SyncScheduler(run, { backoffMs: [30_000, 60_000] });
    s.full();
    await wait(1);
    await wait(31_000);
    await wait(61_000);
    expect(run).toHaveBeenCalledTimes(3);
    run.mockResolvedValueOnce('retry');
    s.full();
    await wait(1);
    expect(run).toHaveBeenCalledTimes(4);
    await wait(31_000); // short wait again, not the long one
    expect(run).toHaveBeenCalledTimes(5);
    s.stop();
  });

  it('treats a pass that throws like a failure, and a signed-out answer as "nothing more until asked"', async () => {
    run.mockRejectedValueOnce(new Error('boom'));
    const s = new SyncScheduler(run, { backoffMs: [10_000] });
    s.full();
    await wait(1);
    await wait(10_500);
    expect(run).toHaveBeenCalledTimes(2);

    run.mockResolvedValue('stop');
    s.full();
    await wait(1);
    const before = run.mock.calls.length;
    await wait(600_000);
    expect(run.mock.calls.length).toBe(before);
    s.full(); // asked again: it checks
    await wait(1);
    expect(run.mock.calls.length).toBe(before + 1);
    s.stop();
  });

  it('does nothing after it is stopped', async () => {
    const s = new SyncScheduler(run);
    s.changed();
    s.stop();
    s.full();
    await wait(60_000);
    expect(run).not.toHaveBeenCalled();
  });
});
