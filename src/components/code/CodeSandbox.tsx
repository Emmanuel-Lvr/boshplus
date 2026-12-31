'use dom';

import type { DOMProps } from 'expo/dom';
import { useEffect, useLayoutEffect, useRef } from 'react';

/** A piece of a runtime file kept by the app: the file's size, and some bytes of it as base64. */
export interface RuntimeChunk {
  size: number;
  data: string;
}

/** Native action: reads `length` bytes of a saved runtime file from `offset` (null when the app has no complete copy). */
export type ReadRuntime = (engine: string, name: string, offset: number, length: number) => Promise<RuntimeChunk | null>;

export interface SandboxJob {
  id: number;
  code: string;
  stdin: string;
  echo: boolean;
}

/**
 * The web side of BoshPlus Codes, rendered by Expo inside its own WebView. It shows one page (`html`) in a sandboxed
 * frame, so the student's code has no way to reach the app, Expo's native bridge or this page: all it can do is send text up
 * through `postMessage`. Messages from the frame go to the app through `onMessage`; a job for the frame comes in as a prop.
 * Changing `reload` loads the page again inside the same web view (the app does not remount this component to refresh).
 * `session` is different for every mount of the screen: iOS may hand the same web view (with the page the last screen left in it)
 * to a new screen, and a runtime that already announced itself to the old screen would otherwise never announce itself again.
 */
/** Bytes already handed over this life of the web view, so a second screen does not fetch the 9 MB again. */
const delivered = new Map<string, ArrayBuffer>();
/** About 384 KiB of a file per call across the bridge (it carries text, so it goes as base64): small enough that typing never waits for it. */
const CHUNK = 393216;

async function runtimeFile(read: ReadRuntime, engine: string, name: string): Promise<ArrayBuffer | null> {
  const key = `${engine}/${name}`;
  const hit = delivered.get(key);
  if (hit) return hit;
  const head = await read(engine, name, 0, 0);
  if (!head) return null;
  const out = new Uint8Array(head.size);
  let offset = 0;
  while (offset < head.size) {
    const part = await read(engine, name, offset, CHUNK);
    if (!part || part.data === '') return null;
    const binary = atob(part.data);
    for (let i = 0; i < binary.length; i += 1) out[offset + i] = binary.charCodeAt(i);
    offset += binary.length;
  }
  delivered.set(key, out.buffer);
  return out.buffer;
}

export default function CodeSandbox({
  html,
  reload,
  session,
  job,
  onMessage,
  readRuntime,
}: {
  html: string;
  reload: number;
  session: string;
  job: SandboxJob | null;
  onMessage: (data: string) => Promise<void>;
  /** Lets a page that was built to use the app's own copy of its runtime read the files. */
  readRuntime?: ReadRuntime;
  dom?: DOMProps;
}) {
  const frame = useRef<HTMLIFrameElement>(null);

  // A layout effect, so the listener is in place in the same task that puts the frame on the page: a frame whose scripts are
  // already cached can announce itself at once, and a message sent before anyone listens is lost.
  useLayoutEffect(() => {
    const listen = (e: MessageEvent) => {
      // Only the frame we made may speak, and only in text.
      if (e.source !== frame.current?.contentWindow || typeof e.data !== 'string') return;
      // A page asking for the files of its runtime: answered here, with no round trip through the app's screens.
      if (e.data.startsWith('{"type":"need"')) {
        const stamp = session.replace(/[^A-Za-z0-9]/g, '');
        const say = (text: string) => void onMessage(JSON.stringify({ type: 'status', text, s: stamp }));
        void answerNeed(e.data, frame.current?.contentWindow ?? null, readRuntime, say);
        return;
      }
      void onMessage(e.data);
    };
    window.addEventListener('message', listen);
    return () => window.removeEventListener('message', listen);
  }, [onMessage, readRuntime, session]);

  // Expo hands props across as a fresh object each time it re-sends them, so the same job must not run twice: go by its id.
  const lastJob = useRef(0);
  useEffect(() => {
    if (!job || job.id === lastJob.current) return;
    lastJob.current = job.id;
    frame.current?.contentWindow?.postMessage({ boshRun: job }, '*');
  }, [job]);

  return <iframe key={`${session}:${reload}`} ref={frame} title="Code sandbox" sandbox="allow-scripts" srcDoc={html} style={{ border: 0, width: '100%', height: '100%', display: 'block', background: '#ffffff' }} />;
}

async function answerNeed(raw: string, target: Window | null, read: ReadRuntime | undefined, say: (text: string) => void): Promise<void> {
  if (!target) return;
  let engine = '';
  let names: string[] = [];
  try {
    const m = JSON.parse(raw) as { engine?: unknown; names?: unknown };
    engine = typeof m.engine === 'string' ? m.engine : '';
    names = Array.isArray(m.names) ? m.names.filter((n): n is string => typeof n === 'string').slice(0, 12) : [];
  } catch {
    return;
  }
  try {
    if (!read || engine === '' || names.length === 0) throw new Error('no runtime');
    const files: Record<string, ArrayBuffer> = {};
    for (const [i, name] of names.entries()) {
      say(`Loading the runtime from this phone (${i + 1} of ${names.length})...`);
      const bytes = await runtimeFile(read, engine, name);
      if (!bytes) throw new Error('missing');
      // A copy is sent (and handed over), so the one kept here stays whole.
      files[name] = bytes.slice(0);
    }
    say('Starting…');
    target.postMessage({ boshPack: { engine, files } }, '*', Object.values(files));
  } catch {
    // The page goes on to the network by itself.
    target.postMessage({ boshPack: { engine, files: null } }, '*');
  }
}
