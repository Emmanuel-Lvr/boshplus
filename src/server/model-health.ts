/**
 * Remembers which Gemini models are failing, so a route that tries models in order does not make every student wait
 * for a model that is out of quota. Shared by the routes that call Gemini directly (see speak.ts and transcribe.ts).
 *
 * Why this exists: on the free tier a model that has used its daily allowance can take 35 seconds to say so. A route
 * that gives up after a few seconds would read that as a plain timeout and try the same model again on the next
 * request. So the refusal is remembered even when it arrives after the request stopped waiting.
 */

// Kept on globalThis so a development server that reloads a file for every request does not forget it.
const store = globalThis as { __boshModelBlocked?: Map<string, number>; __boshModelStrikes?: Map<string, number>; __boshModelQuota?: Map<string, number> };
const blockedUntil: Map<string, number> = (store.__boshModelBlocked ??= new Map());
const strikes: Map<string, number> = (store.__boshModelStrikes ??= new Map());
// The part of a block that is a quota refusal (a timeout is only a guess, a refusal is a fact).
const quotaUntil: Map<string, number> = (store.__boshModelQuota ??= new Map());

/** "Please retry in 1h40m39s" -> milliseconds; a sensible default when the message does not say. */
export function retryDelayMs(message: string): number {
  const m = message.match(/retry in\s+(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:(\d+(?:\.\d+)?)s)?/i);
  if (!m || (!m[1] && !m[2] && !m[3])) return 10 * 60_000;
  return (Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)) * 1000;
}

/** True for "429 Rate limit exceeded ..." / "quota" failures, whichever error class the SDK used. */
export function isQuotaError(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  const message = error instanceof Error ? error.message : String(error ?? '');
  return status === 429 || /^\s*429\b|rate limit|quota|RESOURCE_EXHAUSTED/i.test(message);
}

/** How long a model that timed out is skipped: 90 seconds the first time, then longer for as long as it keeps failing. */
export function timeoutBlockMs(strikeCount: number): number {
  return Math.min(90_000 * 3 ** Math.max(0, strikeCount - 1), 30 * 60_000);
}

/** Remembers why a model failed so the next request does not wait for it again. Never shortens a block that is already set. */
export function noteFailure(model: string, error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  let ms = 0;
  if (isQuotaError(error)) {
    ms = Math.min(retryDelayMs(message), 3 * 3600_000);
    quotaUntil.set(model, Math.max(quotaUntil.get(model) ?? 0, Date.now() + ms));
  } else if (/timed? ?out|abort/i.test(message)) {
    const count = (strikes.get(model) ?? 0) + 1;
    strikes.set(model, count);
    ms = timeoutBlockMs(count);
  }
  if (ms) blockedUntil.set(model, Math.max(blockedUntil.get(model) ?? 0, Date.now() + ms));
}

/** A model that worked is forgiven its earlier timeouts. */
export function noteSuccess(model: string): void {
  strikes.delete(model);
}

/** True while a model's quota refusal is still in force: asking it again would only cost a wait. */
export function isQuotaBlocked(model: string): boolean {
  return (quotaUntil.get(model) ?? 0) > Date.now();
}

/** The models that may be tried now, in their original order. */
export function usableModels(models: string[]): string[] {
  const now = Date.now();
  return models.filter((m) => (blockedUntil.get(m) ?? 0) < now);
}

/**
 * For a route with no fallback (a voice question cannot be answered any other way): when every model is blocked, the
 * one worth trying anyway is a model that was only blocked for being slow, the one whose block ends soonest. A model
 * that refused for quota is never returned, because asking it again only costs a wait.
 */
export function slowModelToRetry(models: string[]): string | undefined {
  const now = Date.now();
  return models
    .filter((m) => (quotaUntil.get(m) ?? 0) < now)
    .sort((a, b) => (blockedUntil.get(a) ?? 0) - (blockedUntil.get(b) ?? 0))[0];
}

/**
 * Call right after starting a request that will be given up on after a time limit. If the model's quota refusal
 * arrives later, it is still remembered.
 */
export function watchForLateRefusal(model: string, request: Promise<unknown>): void {
  request.catch((error: unknown) => {
    if (isQuotaError(error)) noteFailure(model, error);
  });
}
