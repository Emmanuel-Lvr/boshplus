// Every Motion import in the site goes through here. `motion/react` re-exports framer-motion through a namespace
// import (`import * as fm`), which stops Turbopack from tree-shaking it, so the whole library (drag, layout
// projection …) landed in the first-load bundle. framer-motion's own entry uses named re-exports, so importing
// from it keeps only what is used, and the features stay in the lazy chunk (lib/motion-features.ts).
// framer-motion is the package `motion` wraps; package.json pins it to exactly the version `motion` depends on
// (keep the two in step, or two copies ship).
export { AnimatePresence, LazyMotion, m, MotionConfig } from 'framer-motion';
export type { PanInfo } from 'framer-motion';
