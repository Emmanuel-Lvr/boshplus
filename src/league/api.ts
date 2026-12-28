import { CommunityError } from '@/community/api';
import { t } from '@/i18n';
import type { LeagueBoard, LeagueRow, LeagueScope, LeagueYou } from '@/server/league';
import { currentToken } from '@/sync/auth';

export type { LeagueBoard, LeagueRow, LeagueScope, LeagueYou };

/** The all-courses board's `path` (the server's ALL_COURSES; kept here so the app does not import server code). */
export const ALL_COURSES = 'ALL' as const;

export interface LeagueApi {
  /** This week's board, or with `week: 'last'` the week that just ended (for the Monday result). */
  board(path: LeagueScope, week?: 'this' | 'last'): Promise<LeagueBoard>;
}

const TIMEOUT_MS = 20_000;

/** The client of our own `/api/league` route. `getToken` supplies the signed-in student's session token. */
export function createLeagueApi(getToken: () => Promise<string | null> = currentToken, fetchImpl: typeof fetch = fetch): LeagueApi {
  return {
    async board(path, week = 'this') {
      const token = await getToken();
      if (!token) throw new CommunityError(401, 'unauthorized', t('community.loginAgain'));
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      let response: Response;
      try {
        response = await fetchImpl(`/api/league?path=${encodeURIComponent(path)}${week === 'last' ? '&week=last' : ''}`, { headers: { authorization: `Bearer ${token}` }, signal: controller.signal });
      } catch {
        throw new CommunityError(0, 'offline', t('league.offline'));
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
        throw new CommunityError(response.status, typeof data?.error === 'string' ? data.error : 'server', typeof data?.message === 'string' ? data.message : t('community.genericError'));
      }
      return data as LeagueBoard;
    },
  };
}

export const leagueApi: LeagueApi = createLeagueApi();
