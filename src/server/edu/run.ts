import type { SourceCredit } from '@/edu/types';

import { EduError, Params, cached, within } from './core';
import { isEnabled, missingEnv, providerOf } from './registry';

/** How long a student waits before being told the source is slow. The request itself carries on and fills the cache. */
const PATIENCE_MS = 22000;

/**
 * Runs one operation, e.g. "wikipedia.search": finds it, checks the source is switched on and set up, validates the query,
 * and answers from the cache when it can. Shared by the public route and the owner's "Test connection".
 */
export async function runOp(name: string, query: URLSearchParams, options: { fresh?: boolean; env?: Record<string, string | undefined> } = {}): Promise<{ data: unknown; source: SourceCredit }> {
  const env = options.env ?? process.env;
  const [providerId, opName, extra] = name.split('.');
  const provider = providerId ? providerOf(providerId) : undefined;
  const operation = provider && opName && !extra && Object.prototype.hasOwnProperty.call(provider.ops, opName) ? provider.ops[opName] : undefined;
  if (!provider || !operation) throw new EduError('bad_request', 'Unknown request.');
  if (!(await isEnabled(provider.id))) throw new EduError('disabled');
  if (missingEnv(provider, env).length) throw new EduError('not_configured');
  const params = operation.params(new Params(query));
  // The cache key is built from the VALIDATED parameters, so junk in the query string cannot fill the cache.
  const key = `${name}|${JSON.stringify(params)}`;
  const load = () => operation.run(params, env);
  const work = operation.ttl > 0 && !options.fresh && key.length <= 400 ? cached(provider.id, key, operation.ttl, load) : load();
  const data = await within(work, PATIENCE_MS, () => {
    throw new EduError('slow');
  });
  return { data, source: provider.credit };
}
