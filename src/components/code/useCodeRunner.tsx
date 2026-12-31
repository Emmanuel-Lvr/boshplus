import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import CodeSandbox, { type RuntimeChunk, type SandboxJob } from './CodeSandbox';
import { ensurePack, packReady, readRuntime } from '@/studytools/code/runtimeCache';
import { packBytes, RUNTIME_PACKS } from '@/studytools/code/runtimes';

import {
  cppRunnerPage,
  CPP_TIMEOUT_MS,
  javascriptRunnerPage,
  JS_TIMEOUT_MS,
  MAX_OUTPUT_LINES,
  parseCppError,
  parseMessage,
  parsePythonError,
  parseSqlError,
  SQL_TIMEOUT_MS,
  sqlRunnerPage,
  PYTHON_TIMEOUT_MS,
  pythonRunnerPage,
  type OutputLine,
  type RunError,
  type RunResult,
  type TableResult,
} from '@/studytools/code/runner';

export type RunnerKind = 'python' | 'javascript' | 'cpp' | 'sql';

/** Handed to the web side as a native action (it must be async, and the same function every render). */
const readRuntimeAction = async (engine: string, name: string, offset: number, length: number): Promise<RuntimeChunk | null> => readRuntime(engine, name, offset, length);

const megabytes = (bytes: number): string => (bytes / 1048576 < 1 ? '0.7' : String(Math.round(bytes / 1048576)));
export type RunnerStatus = 'starting' | 'ready' | 'running' | 'failed';

export interface RunJob {
  code: string;
  stdin: string;
  /** Show the prompt and the typed answer in the output, like a terminal does. Tests turn it off. */
  echo?: boolean;
}

export interface CodeRunner {
  /** Render this somewhere in the screen: it is the (invisible) sandbox the code runs in. */
  host: ReactNode;
  status: RunnerStatus;
  /** What the runtime is doing while it starts, or why it failed. */
  message: string;
  /** How much of the language has been downloaded, from 0 to 1, while that is what it is doing. */
  progress: number | null;
  /** The runtime's own version, once it is running (for example "3.11.3"). */
  version?: string;
  run: (job: RunJob) => Promise<RunResult>;
  /** Stops a program that is still running and starts a fresh runtime. */
  stop: () => void;
}

interface Pending {
  id: number;
  lines: OutputLine[];
  tables: TableResult[];
  resolve: (r: RunResult) => void;
  timer: ReturnType<typeof setTimeout>;
  truncated: boolean;
}

const startingText = (kind: RunnerKind): string => (kind === 'python' ? 'Starting Python…' : kind === 'cpp' ? 'Starting the C++ runner…' : kind === 'sql' ? 'Starting SQL…' : 'Starting JavaScript…');

const STARTUP_TIMEOUT_MS: Record<RunnerKind, number> = { javascript: 8000, cpp: 30000, sql: 60000, python: 120000 };

/**
 * The hidden web view sometimes never starts (iOS suspends it, or its page never loads) and then says nothing at all. A
 * runtime that has sent no message within this long is thrown away and started again, a few times, before giving up.
 */
const LIVENESS_MS = 5000;
const MAX_RESTARTS = 3;

/**
 * Runs the student's code in a hidden web view. Only one program runs at a time. A program that never ends is stopped by
 * throwing the web view away (a fresh one starts), so a typo like `while True:` cannot freeze the app.
 */
export function useCodeRunner(kind: RunnerKind, enabled = true): CodeRunner {
  const [job, setJob] = useState<SandboxJob | null>(null);
  const [generation, setGeneration] = useState(0);
  /** Unique to this mount of the screen (see CodeSandbox). */
  const [session] = useState(() => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);
  /** Which web view this is: a restart after silence mounts a new one. */
  const [attempt, setAttempt] = useState(0);
  const aliveRef = useRef(false);
  const [status, setStatus] = useState<RunnerStatus>('starting');
  const [message, setMessage] = useState(() => (kind !== 'javascript' && !packReady(kind) ? `Downloading ${RUNTIME_PACKS[kind].label} (about ${megabytes(packBytes(kind))} MB, first run only)...` : startingText(kind)));
  const [progress, setProgress] = useState<number | null>(null);
  const [version, setVersion] = useState<string | undefined>();
  const pending = useRef<Pending | null>(null);
  const nextId = useRef(1);
  const readyRef = useRef(false);
  const waiters = useRef<((ok: boolean) => void)[]>([]);

  // Where the runtime comes from: the copy kept on the phone once it is there, else (first run) it is fetched and kept, and if that
  // cannot be done the page falls back to the network as it always did. JavaScript has no runtime to fetch.
  const [source, setSource] = useState<'checking' | 'phone' | 'network'>(() => (kind === 'javascript' ? 'network' : packReady(kind) ? 'phone' : 'checking'));
  useEffect(() => {
    if (!enabled || kind === 'javascript' || source !== 'checking') return undefined;
    let cancelled = false;
    const name = RUNTIME_PACKS[kind].label;
    void ensurePack(kind, (p) => {
      if (cancelled) return;
      setMessage(`Downloading ${name}... ${Math.round((p.done / p.total) * 100)}%`);
      setProgress(p.done / p.total);
    }).then((ok) => {
      if (cancelled) return;
      setProgress(null);
      setMessage(startingText(kind));
      setSource(ok ? 'phone' : 'network');
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, kind, source]);

  const packed = source === 'phone';
  const page = useMemo(
    () => (kind === 'python' ? pythonRunnerPage(session, packed) : kind === 'cpp' ? cppRunnerPage(session, packed) : kind === 'sql' ? sqlRunnerPage(session, packed) : javascriptRunnerPage(session)),
    [kind, session, packed],
  );

  const settleWaiters = useCallback((ok: boolean) => {
    const list = waiters.current;
    waiters.current = [];
    list.forEach((w) => w(ok));
  }, []);

  const finish = useCallback((result: RunResult) => {
    const p = pending.current;
    if (!p) return;
    clearTimeout(p.timer);
    pending.current = null;
    p.resolve(result);
    setStatus('ready');
  }, []);

  // Each new web view (the first, one after a stop, one after silence) gets a liveness check and a start-up deadline.
  useEffect(() => {
    if (!enabled || source === 'checking') return undefined;
    aliveRef.current = false;
    const live = setTimeout(() => {
      if (aliveRef.current || readyRef.current) return;
      if (attempt < MAX_RESTARTS) setAttempt((a) => a + 1);
    }, LIVENESS_MS);
    const startup = setTimeout(() => {
      if (!readyRef.current) {
        setStatus('failed');
        setMessage(kind === 'python' ? 'Python did not start. Check your internet connection (the first run downloads it) and try again.' : kind === 'cpp' ? 'The C and C++ runner did not start. Check your internet connection and try again.' : kind === 'sql' ? 'SQL did not start. Check your internet connection (the first run downloads it) and try again.' : 'JavaScript did not start.');
        settleWaiters(false);
      }
    }, STARTUP_TIMEOUT_MS[kind]);
    return () => {
      clearTimeout(live);
      clearTimeout(startup);
    };
  }, [generation, attempt, kind, enabled, source, settleWaiters]);

  // Leaving the screen ends whatever was running.
  useEffect(
    () => () => {
      const p = pending.current;
      if (p) {
        clearTimeout(p.timer);
        pending.current = null;
        p.resolve({ ok: false, lines: p.lines, ms: 0, error: { name: 'Stopped', message: 'The run was cancelled.' } });
      }
      settleWaiters(false);
    },
    [settleWaiters],
  );

  const onMessage = useCallback(
    async (data: string) => {
      const m = parseMessage(data);
      if (!m) return;
      // A page left over from an earlier screen (iOS recycles the web view) is not ours.
      if ((m.session ?? '') !== session.replace(/[^A-Za-z0-9]/g, '')) return;
      aliveRef.current = true;
      if (m.type === 'ready') {
        readyRef.current = true;
        setVersion(m.version);
        setStatus('ready');
        setMessage('');
        settleWaiters(true);
      } else if (m.type === 'status') {
        setMessage(m.text);
      } else if (m.type === 'fatal') {
        setStatus('failed');
        setMessage(m.message);
        settleWaiters(false);
      } else if (m.type === 'out' || m.type === 'err') {
        const p = pending.current;
        if (!p || p.id !== m.id) return;
        if (p.lines.length >= MAX_OUTPUT_LINES + 1) {
          p.truncated = true;
          return;
        }
        p.lines.push({ stream: m.type, text: m.text });
      } else if (m.type === 'table') {
        const p = pending.current;
        if (!p || p.id !== m.id) return;
        p.tables.push({ columns: m.columns, rows: m.rows, truncated: m.truncated, total: m.total });
      } else if (m.type === 'done') {
        const p = pending.current;
        if (!p || p.id !== m.id) return;
        const error: RunError | undefined = m.error ? (kind === 'python' ? parsePythonError(m.error.message) : kind === 'cpp' ? parseCppError(m.error.message) : kind === 'sql' ? parseSqlError(m.error.message) : { name: m.error.name, message: m.error.message }) : undefined;
        finish({ ok: !error, lines: p.lines, tables: p.tables, error, ms: m.ms, truncated: p.truncated });
      }
    },
    [finish, kind, session, settleWaiters],
  );

  const restart = useCallback(() => {
    readyRef.current = false;
    setJob(null);
    setStatus('starting');
    setMessage(startingText(kind));
    setGeneration((g) => g + 1);
  }, [kind]);

  const stop = useCallback(() => {
    const p = pending.current;
    if (p) {
      clearTimeout(p.timer);
      pending.current = null;
      p.resolve({ ok: false, lines: p.lines, ms: 0, error: { name: 'Stopped', message: 'You stopped the program.' } });
    }
    restart();
  }, [restart]);

  const run = useCallback(
    (request: RunJob): Promise<RunResult> =>
      new Promise<RunResult>((resolve) => {
        const start = () => {
          const id = nextId.current++;
          const timeout = kind === 'python' ? PYTHON_TIMEOUT_MS : kind === 'cpp' ? CPP_TIMEOUT_MS : kind === 'sql' ? SQL_TIMEOUT_MS : JS_TIMEOUT_MS;
          const timer = setTimeout(() => {
            const p = pending.current;
            if (!p || p.id !== id) return;
            pending.current = null;
            p.resolve({
              ok: false,
              lines: p.lines,
              ms: timeout,
              timedOut: true,
              truncated: p.truncated,
              error: { name: 'TimeoutError', message: `The program ran for more than ${Math.round(timeout / 1000)} seconds and was stopped. Check for a loop that never ends.` },
            });
            restart();
          }, timeout);
          pending.current = { id, lines: [], tables: [], resolve, timer, truncated: false };
          setStatus('running');
          setJob({ id, code: request.code, stdin: request.stdin, echo: request.echo !== false });
        };

        if (pending.current) {
          resolve({ ok: false, lines: [], ms: 0, error: { name: 'Busy', message: 'A program is already running.' } });
          return;
        }
        if (readyRef.current) {
          start();
          return;
        }
        waiters.current.push((ok) => {
          if (ok) start();
          else resolve({ ok: false, lines: [], ms: 0, error: { name: 'RuntimeError', message: 'The runtime is not available. Check your connection and try again.' } });
        });
      }),
    [kind, restart],
  );

  const host = enabled && source !== 'checking' ? (
    // Kept small but real: a web view that is 1 pixel wide and fully transparent is treated as hidden, and iOS suspends it at
    // random (the runtime then never reports in). It sits under everything and cannot be touched.
    <View pointerEvents="none" style={{ position: 'absolute', width: 48, height: 48, opacity: 0.02, left: 0, top: 0, zIndex: -1 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <CodeSandbox key={`${kind}-${attempt}-${packed ? 'p' : 'n'}`} html={page} reload={generation} session={session} job={job} onMessage={onMessage} readRuntime={readRuntimeAction} dom={{ style: { width: 48, height: 48 }, scrollEnabled: false }}
      />
    </View>
  ) : null;

  return { host, status, message, progress, version, run, stop };
}
