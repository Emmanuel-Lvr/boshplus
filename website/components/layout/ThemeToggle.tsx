'use client';

import { useState, useSyncExternalStore } from 'react';

import { Icon } from '@/components/ui/Icon';
import { AnimatePresence, m } from '@/lib/motion';

type Theme = 'system' | 'light' | 'dark';
const KEY = 'bp-theme';
const ORDER: Theme[] = ['system', 'light', 'dark'];
const META: Record<Theme, { icon: string; label: string }> = {
  system: { icon: 'contrast', label: 'Theme: follow system' },
  light: { icon: 'light_mode', label: 'Theme: light' },
  dark: { icon: 'dark_mode', label: 'Theme: dark' },
};

const listeners = new Set<() => void>();
function read(): Theme {
  try {
    const t = localStorage.getItem(KEY);
    return t === 'light' || t === 'dark' ? t : 'system';
  } catch {
    return 'system';
  }
}
function write(t: Theme) {
  try {
    if (t === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, t);
  } catch {
    // Private mode: the choice just won't be remembered.
  }
  if (t === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Cycles system → light → dark. The choice is applied before paint by the script in app/layout.tsx. */
export function ThemeToggle({ className }: { className?: string }) {
  const theme = useSyncExternalStore(subscribe, read, () => 'system' as Theme);
  const next = ORDER[(ORDER.indexOf(theme) + 1) % ORDER.length];
  // The icon only spins between themes once the visitor has clicked. On load the server's "system" icon is
  // swapped for the saved theme in place: an exit animation started that early (before Motion's lazy features
  // arrive) would never finish and leave both icons showing.
  const [clicked, setClicked] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        setClicked(true);
        write(next);
      }}
      aria-label={`${META[theme].label}. Switch to ${next === 'system' ? 'system' : next}.`}
      title={META[theme].label}
      className={
        className ??
        'tactile-sm inline-flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border-[1.5px] border-line bg-card text-ink'
      }
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <m.span
          key={clicked ? theme : 'initial'}
          initial={{ rotate: -90, opacity: 0, scale: 0.6 }}
          animate={{ rotate: 0, opacity: 1, scale: 1 }}
          exit={{ rotate: 90, opacity: 0, scale: 0.6 }}
          transition={{ type: 'spring', stiffness: 400, damping: 22 }}
          className="inline-flex"
        >
          <Icon name={META[theme].icon} size={22} />
        </m.span>
      </AnimatePresence>
    </button>
  );
}
