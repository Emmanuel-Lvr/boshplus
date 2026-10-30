'use client';

import { createContext, useContext, type ReactNode } from 'react';

import type { ClientDict } from '@/content';

const LangContext = createContext<ClientDict | null>(null);

export function LangProvider({ value, children }: { value: ClientDict; children: ReactNode }) {
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

/** The current page's words, for client components: `const { forms } = useDict();` */
export function useDict(): ClientDict {
  const d = useContext(LangContext);
  if (!d) throw new Error('useDict() needs <LangProvider> (app/[lang]/layout.tsx)');
  return d;
}
