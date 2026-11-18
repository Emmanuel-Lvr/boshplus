import type { AcademicPath } from '@/academic/types';
import type { EnrichResult } from '@/server/knowledge/live';
import type { GeneratedLesson, Reference } from '@/server/lessons/engine';
import type { LessonPlan } from '@/server/lessons/plan';
import type { QualityReport } from '@/server/lessons/quality';
import { currentToken } from '@/sync/auth';

export type { GeneratedLesson, LessonPlan, QualityReport, Reference, EnrichResult };

/** A lesson waiting for the owner, as /api/knowledge-admin lists it. */
export interface StudioDraft {
  id: number;
  subjectId: string;
  topic: string;
  level: string;
  lang: 'en' | 'fr';
  version: number;
  status: 'draft' | 'approved' | 'rejected';
  content: GeneratedLesson;
  sources: Reference[];
  quality: QualityReport;
  createdAt: number;
}

export interface StudioLive {
  id: number;
  subjectId: string;
  topic: string;
  lang: 'en' | 'fr';
  version: number;
  title: string;
}

export interface StudioOverview {
  stats: { documents?: number; media?: number; facts?: number; lessons?: number; bytes?: number };
  drafts: StudioDraft[];
  live: StudioLive[];
}

export interface GenerateRequest {
  subjectId: string;
  topic: string;
  path: AcademicPath;
  lang: 'en' | 'fr';
  hint?: string;
  unit?: string;
  order?: number;
}

export interface GenerateResult {
  id: number;
  version: number;
  duplicate: boolean;
  quality: QualityReport;
  lesson: GeneratedLesson;
  fetched?: EnrichResult;
}

export class StudioError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
  /** Worth trying again later (no connection, server busy, AI limit), as opposed to a request that will never work. */
  get retryable(): boolean {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }
}

export interface StudioApi {
  overview(): Promise<StudioOverview>;
  plan(subjectId: string, path: AcademicPath): Promise<LessonPlan>;
  generate(req: GenerateRequest): Promise<GenerateResult>;
  review(id: number, status: 'approved' | 'rejected'): Promise<void>;
}

/** The owner's client of /api/knowledge-admin. Writing one lesson can take a couple of minutes, so it waits longer. */
export function createStudioApi(getToken: () => Promise<string | null> = currentToken, fetchImpl: typeof fetch = fetch): StudioApi {
  async function call<T>(method: 'GET' | 'POST', body: unknown, timeoutMs: number): Promise<T> {
    const token = await getToken();
    if (!token) throw new StudioError(401, 'unauthorized', 'Please sign in again.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;
    try {
      response = await fetchImpl('/api/knowledge-admin', {
        method,
        headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
    } catch {
      throw new StudioError(0, 'offline', 'Could not reach the server. Check your connection and try again.');
    } finally {
      clearTimeout(timer);
    }
    let data: unknown = null;
    try {
      data = await response.json();
    } catch {
      // Not JSON: handled by the status below.
    }
    const d = (data ?? {}) as { error?: unknown; message?: unknown };
    if (!response.ok) throw new StudioError(response.status, typeof d.error === 'string' ? d.error : 'server', typeof d.message === 'string' ? d.message : 'Something went wrong. Please try again.');
    return data as T;
  }

  return {
    async overview() {
      const data = await call<Partial<StudioOverview>>('GET', undefined, 30_000);
      return { stats: data.stats ?? {}, drafts: Array.isArray(data.drafts) ? data.drafts : [], live: Array.isArray(data.live) ? data.live : [] };
    },
    async plan(subjectId, path) {
      return (await call<{ plan: LessonPlan }>('POST', { action: 'plan', subjectId, path }, 90_000)).plan;
    },
    async generate(req) {
      return call<GenerateResult>('POST', { action: 'generate', ...req }, 240_000);
    },
    async review(id, status) {
      await call('POST', { action: 'review', id, status }, 30_000);
    },
  };
}

export const studioApi: StudioApi = createStudioApi();
