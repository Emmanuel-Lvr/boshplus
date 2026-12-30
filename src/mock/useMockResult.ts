import { useCallback, useEffect, useState } from 'react';

import { useMock } from './store';
import { fetchResult } from './sync';
import type { MockResult } from './types';

/** One paper's result: the copy on the phone at once, else the server's. `outcome` stays null while it is being asked for. */
export function useMockResult(paper: string | undefined): { result: MockResult | null; outcome: Awaited<ReturnType<typeof fetchResult>> | null; retry: () => void } {
  const result = useMock((s) => (paper ? (s.results[paper] ?? null) : null));
  const [outcome, setOutcome] = useState<Awaited<ReturnType<typeof fetchResult>> | null>(paper ? null : 'none');
  const have = result !== null;
  const ask = useCallback(() => {
    if (paper) void fetchResult(paper).then(setOutcome);
  }, [paper]);
  useEffect(() => {
    if (!have) ask();
  }, [ask, have]);
  const retry = useCallback(() => {
    setOutcome(null);
    ask();
  }, [ask]);
  return { result, outcome, retry };
}
