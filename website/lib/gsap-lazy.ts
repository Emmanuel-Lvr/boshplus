'use client';

import type { gsap as Gsap } from 'gsap';
import type { ScrollTrigger as ScrollTriggerType } from 'gsap/ScrollTrigger';
import type { SplitText as SplitTextType } from 'gsap/SplitText';
import { useEffect, type DependencyList, type RefObject } from 'react';

import { MQ } from './mq';

export type GsapKit = { gsap: typeof Gsap; ScrollTrigger: typeof ScrollTriggerType; SplitText: typeof SplitTextType; MQ: typeof MQ };
type Context = ReturnType<typeof Gsap.context>;

/** A fresh task, so the work after it runs separately from the work before it (no long tasks on load). */
const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

let loading: Promise<GsapKit> | null = null;

/**
 * GSAP and its plugins (~100 KB) load on demand, after the page has hydrated, so they stay off the critical
 * path for the first paint. The core and each plugin are separate chunks, fetched together but evaluated in
 * separate tasks. Registers the same plugins and defaults as lib/gsap.ts.
 */
export function loadGsap() {
  return (loading ??= (async () => {
    const core = import('gsap');
    const st = import('gsap/ScrollTrigger');
    const split = import('gsap/SplitText');
    const text = import('gsap/TextPlugin');
    const { gsap } = await core;
    await nextTask();
    const { ScrollTrigger } = await st;
    await nextTask();
    const { SplitText } = await split;
    const { TextPlugin } = await text;
    // Every section must be rendering normally before ScrollTrigger measures anything (lib/first-paint.ts).
    window.__bpRenderAll?.();
    gsap.registerPlugin(ScrollTrigger, SplitText, TextPlugin);
    gsap.defaults({ ease: 'power3.out', duration: 0.8 });
    return { gsap, ScrollTrigger, SplitText, MQ };
  })());
}

// Set-ups run one per task, in the order their components mounted (ScrollTrigger positions depend on that order).
let queue: Promise<void> = Promise.resolve();

/**
 * Like useGSAP, but GSAP is loaded lazily: `setup` runs inside a gsap.context (scoped to `scope`) once GSAP has
 * loaded, each set-up in its own task, and everything it created is reverted on unmount or when `dependencies`
 * change. `setup` may return a cleanup function, as with gsap.context.
 */
export function useLazyGSAP(
  setup: (g: GsapKit) => void | (() => void),
  { scope, dependencies = [] }: { scope?: RefObject<Element | null> | string; dependencies?: DependencyList } = {},
) {
  useEffect(() => {
    let ctx: Context | undefined;
    let alive = true;
    queue = queue
      .then(async () => {
        const g = await loadGsap();
        await nextTask();
        if (!alive) return;
        const root = typeof scope === 'string' ? document.querySelector(scope) : scope?.current;
        ctx = g.gsap.context(() => setup(g), root ?? undefined);
      })
      .catch((error: unknown) => console.error(error));
    return () => {
      alive = false;
      ctx?.revert();
    };
    // `setup` and `scope` are read once per run, like useGSAP; re-run only when `dependencies` change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependencies);
}
