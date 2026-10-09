import type { AcademicPath } from '@/academic';
import { CommunityError } from '@/community/api';
import type { LeagueBoard, LeagueRow, LeagueYou } from '@/server/league';
import { currentToken } from '@/sync/auth';

export type { LeagueBoard, LeagueRow, LeagueYou };

export interface LeagueApi {
  board(path: AcademicPath): Promise<LeagueBoard>;
}

const TIMEOUT_MS = 20_000;

/** The client of our own `/api/league` route. `getToken` supplies the signed-in student's session token. */
export function createLeagueApi(getToken: () => Promise<string | null> = currentToken, fetchImpl: typeof fetch = fetch): LeagueApi {
  return {
    async board(path) {
      const token = await getToken();
      if (!token) throw new CommunityError(401, 'unauthorized', 'Please sign in again.');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      let response: Response;
      try {
        response = await fetchImpl(`/api/league?path=${encodeURIComponent(path)}`, { headers: { authorization: `Bearer ${token}` }, signal: controller.signal });
      } catch {
        throw new CommunityError(0, 'offline', 'Could not reach the league. Check your connection and try again.');
      } finally {
        clearTimeout(timer);
      }
      let data: any = null;
      try {
        data = await response.json();
      } catch {
        // Not JSON: handled below by status.
      }
      if (!response.ok || !data || !Array.isArray(data.rows) || !data.week) {
        throw new CommunityError(response.status, typeof data?.error === 'string' ? data.error : 'server', typeof data?.message === 'string' ? data.message : 'Something went wrong. Please try again.');
      }
      return data as LeagueBoard;
    },
  };
}

export const leagueApi: LeagueApi = createLeagueApi();
