import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import type { WebView as WebViewType, WebViewMessageEvent } from 'react-native-webview';

import { loadWebView, WEBVIEW_MISSING } from './webview';

import {
  javascriptRunnerPage,
  JS_TIMEOUT_MS,
  MAX_OUTPUT_LINES,
  parseMessage,
  parsePythonError,
  PYTHON_TIMEOUT_MS,
  pythonRunnerPage,
  type OutputLine,
  type RunError,
  type RunResult,
} from '@/studytools/code/runner';

export type RunnerKind = 'python' | 'javascript';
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
  /** The runtime's own version, once it is running (for example "3.11.3"). */
  version?: string;
  run: (job: RunJob) => Promise<RunResult>;
  /** Stops a program that is still running and starts a fresh runtime. */
  stop: () => void;
}

interface Pending {
  id: number;
  lines: OutputLine[];
  resolve: (r: RunResult) => void;
  timer: ReturnType<typeof setTimeout>;
  truncated: boolean;
}

const WebViewAvailable = (): boolean => loadWebView() !== null;

const startingText = (kind: RunnerKind): string => (kind === 'python' ? 'Starting Python...' : 'Starting JavaScript...');

const STARTUP_TIMEOUT_MS: Record<RunnerKind, number> = { javascript: 8000, python: 120000 };

/**
 * Runs the student's code in a hidden web view. Only one program runs at a time. A program that never ends is stopped by
 * throwing the web view away (a fresh one starts), so a typo like `while True:` cannot freeze the app.
 */
export function useCodeRunner(kind: RunnerKind, enabled = true): CodeRunner {
  const web = useRef<WebViewType>(null);
  const WebView = useMemo(() => loadWebView()?.WebView ?? null, []);
  const [generation, setGeneration] = useState(0);
  const [status, setStatus] = useState<RunnerStatus>(WebViewAvailable() ? 'starting' : 'failed');
  const [message, setMessage] = useState(WebViewAvailable() ? startingText(kind) : WEBVIEW_MISSING);
  const [version, setVersion] = useState<string | undefined>();
  const pending = useRef<Pending | null>(null);
  const nextId = useRef(1);
  const readyRef = useRef(false);
  const waiters = useRef<((ok: boolean) => void)[]>([]);

  const page = useMemo(() => (kind === 'python' ? pythonRunnerPage() : javascriptRunnerPage()), [kind]);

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

  // Each new web view (the first, and one after every stop) gets a start-up deadline.
  useEffect(() => {
    if (!enabled) return undefined;
    const timer = setTimeout(() => {
      if (!readyRef.current) {
        setStatus('failed');
        setMessage(kind === 'python' ? 'Python did not start. Check your internet connection (the first run downloads it) and try again.' : 'JavaScript did not start.');
        settleWaiters(false);
      }
    }, STARTUP_TIMEOUT_MS[kind]);
    return () => clearTimeout(timer);
  }, [generation, kind, enabled, settleWaiters]);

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
    (e: WebViewMessageEvent) => {
      const m = parseMessage(e.nativeEvent.data);
      if (!m) return;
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
      } else if (m.type === 'done') {
        const p = pending.current;
        if (!p || p.id !== m.id) return;
        const error: RunError | undefined = m.error ? (kind === 'python' ? parsePythonError(m.error.message) : { name: m.error.name, message: m.error.message }) : undefined;
        finish({ ok: !error, lines: p.lines, error, ms: m.ms, truncated: p.truncated });
      }
    },
    [finish, kind, settleWaiters],
  );

  const restart = useCallback(() => {
    readyRef.current = false;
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
    (job: RunJob): Promise<RunResult> =>
      new Promise<RunResult>((resolve) => {
        const start = () => {
          const id = nextId.current++;
          const timeout = kind === 'python' ? PYTHON_TIMEOUT_MS : JS_TIMEOUT_MS;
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
          pending.current = { id, lines: [], resolve, timer, truncated: false };
          setStatus('running');
          const payload = JSON.stringify({ id, code: job.code, stdin: job.stdin, echo: job.echo !== false });
          web.current?.injectJavaScript(`window.__run(${payload}); true;`);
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

  const host = enabled && WebView ? (
    <View pointerEvents="none" style={{ position: 'absolute', width: 1, height: 1, opacity: 0, left: 0, top: 0 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <WebView
        key={`${kind}-${generation}`}
        ref={web}
        originWhitelist={['*']}
        source={{ html: page }}
        onMessage={onMessage}
        javaScriptEnabled
        domStorageEnabled={false}
        cacheEnabled
        sharedCookiesEnabled={false}
        thirdPartyCookiesEnabled={false}
        setSupportMultipleWindows={false}
        javaScriptCanOpenWindowsAutomatically={false}
        allowsLinkPreview={false}
        onShouldStartLoadWithRequest={(req) => req.url === 'about:blank' || req.url.startsWith('data:') || req.url.startsWith('https://cdn.jsdelivr.net/')}
        onError={() => {
          setStatus('failed');
          setMessage(kind === 'python' ? 'Python could not be loaded. Check your internet connection and try again.' : 'JavaScript could not start.');
          settleWaiters(false);
        }}
        onHttpError={() => {
          setStatus('failed');
          setMessage('The Python runtime could not be downloaded. Try again in a moment.');
          settleWaiters(false);
        }}
      />
    </View>
  ) : null;

  return { host, status, message, version, run, stop };
}
