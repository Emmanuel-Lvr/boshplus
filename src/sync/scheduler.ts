/**
 * Decides when a sync pass runs, so the rest of the code only says "something changed" or "do it now":
 *  - changes are gathered and saved at most once per `debounceMs` (a quiz answers many questions in a row);
 *  - "do it now" (app start, back in the foreground, signed in) runs at once;
 *  - one pass at a time: a request that arrives during a pass runs after it;
 *  - a pass that fails because of the network is tried again after 30 s, 1 min, 2 min, then every 5 min.
 */

export type RunReason = 'full' | 'changes';
/** 'ok': done. 'retry': try again later (no connection, server busy). 'stop': nothing to do until asked again (signed out). */
export type RunResult = 'ok' | 'retry' | 'stop';

export interface SchedulerOptions {
  debounceMs?: number;
  backoffMs?: number[];
}

export class SyncScheduler {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running = false;
  private pending: RunReason | null = null;
  private failures = 0;
  private stopped = false;
  private readonly debounceMs: number;
  private readonly backoffMs: number[];

  constructor(
    private readonly runPass: (reason: RunReason) => Promise<RunResult>,
    options: SchedulerOptions = {},
  ) {
    this.debounceMs = options.debounceMs ?? 5000;
    this.backoffMs = options.backoffMs ?? [30_000, 60_000, 120_000, 300_000];
  }

  /** Something on the phone changed: save soon. */
  changed(): void {
    this.request('changes', this.debounceMs);
  }

  /** Check everything now (the app opened, came back to the front, or someone signed in). */
  full(): void {
    this.failures = 0;
    this.request('full', 0);
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private request(reason: RunReason, delayMs: number): void {
    if (this.stopped) return;
    // A full pass covers what a changes-only pass would do.
    this.pending = this.pending === 'full' || reason === 'full' ? 'full' : 'changes';
    if (this.running) return; // runs again when the current pass is over
    if (this.timer) {
      // Already waiting: only a request that is more urgent than what remains moves it forward.
      if (delayMs > 0) return;
      clearTimeout(this.timer);
    }
    this.timer = setTimeout(() => void this.run(), delayMs);
  }

  private async run(): Promise<void> {
    this.timer = null;
    if (this.stopped || !this.pending) return;
    const reason = this.pending;
    this.pending = null;
    this.running = true;
    let result: RunResult;
    try {
      result = await this.runPass(reason);
    } catch {
      result = 'retry';
    }
    this.running = false;
    if (this.stopped) return;

    if (result === 'retry') {
      const wait = this.backoffMs[Math.min(this.failures, this.backoffMs.length - 1)];
      this.failures++;
      this.pending = 'full';
      this.timer = setTimeout(() => void this.run(), wait);
      return;
    }
    this.failures = 0;
    if (result === 'stop') {
      this.pending = null;
      return;
    }
    // Something changed while the pass was running: look again soon.
    if (this.pending) this.timer = setTimeout(() => void this.run(), this.pending === 'full' ? 0 : this.debounceMs);
  }
}
