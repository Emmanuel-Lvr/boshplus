'use dom';

import type { DOMProps } from 'expo/dom';
import { useEffect, useLayoutEffect, useRef } from 'react';

export interface SandboxJob {
  id: number;
  code: string;
  stdin: string;
  echo: boolean;
}

/**
 * The web side of the Code Playground, rendered by Expo inside its own WebView. It shows one page (`html`) in a sandboxed
 * frame, so the student's code has no way to reach the app, Expo's native bridge or this page: all it can do is send text up
 * through `postMessage`. Messages from the frame go to the app through `onMessage`; a job for the frame comes in as a prop.
 * Changing `reload` loads the page again inside the same web view (the app does not remount this component to refresh).
 * `session` is different for every mount of the screen: iOS may hand the same web view (with the page the last screen left in it)
 * to a new screen, and a runtime that already announced itself to the old screen would otherwise never announce itself again.
 */
export default function CodeSandbox({ html, reload, session, job, onMessage }: { html: string; reload: number; session: string; job: SandboxJob | null; onMessage: (data: string) => Promise<void>; dom?: DOMProps }) {
  const frame = useRef<HTMLIFrameElement>(null);

  // A layout effect, so the listener is in place in the same task that puts the frame on the page: a frame whose scripts are
  // already cached can announce itself at once, and a message sent before anyone listens is lost.
  useLayoutEffect(() => {
    const listen = (e: MessageEvent) => {
      // Only the frame we made may speak, and only in text.
      if (e.source !== frame.current?.contentWindow || typeof e.data !== 'string') return;
      void onMessage(e.data);
    };
    window.addEventListener('message', listen);
    return () => window.removeEventListener('message', listen);
  }, [onMessage]);

  // Expo hands props across as a fresh object each time it re-sends them, so the same job must not run twice: go by its id.
  const lastJob = useRef(0);
  useEffect(() => {
    if (!job || job.id === lastJob.current) return;
    lastJob.current = job.id;
    frame.current?.contentWindow?.postMessage({ boshRun: job }, '*');
  }, [job]);

  return <iframe key={`${session}:${reload}`} ref={frame} title="Code sandbox" sandbox="allow-scripts" srcDoc={html} style={{ border: 0, width: '100%', height: '100%', display: 'block', background: '#ffffff' }} />;
}
