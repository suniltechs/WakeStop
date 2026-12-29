import type { CommutePeriod } from '../types';

export const LAUNCH_SCHEME = 'wakestop';

export type LaunchAction =
  | { kind: 'start-leg'; routeId: string; period: CommutePeriod }
  | { kind: 'open-saved' };

export function buildStartLegUrl(
  routeId: string,
  period: CommutePeriod,
): string {
  return `${LAUNCH_SCHEME}://start?route=${encodeURIComponent(routeId)}&leg=${period}`;
}

export function buildOpenSavedUrl(): string {
  return `${LAUNCH_SCHEME}://saved`;
}

function readQuery(query: string): Record<string, string> {
  const params: Record<string, string> = {};
  for (const pair of query.split('&')) {
    if (!pair) continue;
    const [rawKey, ...rawValue] = pair.split('=');
    try {
      params[decodeURIComponent(rawKey)] = decodeURIComponent(
        rawValue.join('='),
      );
    } catch {
      // Ignore malformed escapes; the action is rejected below if needed.
    }
  }
  return params;
}

// Parses links opened from the widget and app shortcuts. Anything else,
// including dev-client URLs, returns null and is ignored.
export function parseLaunchUrl(
  url: string | null | undefined,
): LaunchAction | null {
  if (!url) return null;

  const prefix = `${LAUNCH_SCHEME}://`;
  if (!url.toLowerCase().startsWith(prefix)) return null;

  const rest = url.slice(prefix.length).split('#')[0];
  const queryIndex = rest.indexOf('?');
  const path = (queryIndex >= 0 ? rest.slice(0, queryIndex) : rest)
    .replace(/\/+$/, '')
    .toLowerCase();
  const params = readQuery(queryIndex >= 0 ? rest.slice(queryIndex + 1) : '');

  if (path === 'saved') return { kind: 'open-saved' };

  if (path === 'start') {
    const routeId = params.route?.trim();
    const period = params.leg;
    if (!routeId || (period !== 'am' && period !== 'pm')) return null;
    return { kind: 'start-leg', routeId, period };
  }

  return null;
}

export type LaunchRecord = {
  url: string;
  at: number;
};

// Android replays the link that cold-started the app when it is reopened from
// Recents after being killed, and the shortcut library re-reports its launch
// action when the activity is recreated.
export const LAUNCH_REPLAY_WINDOW_MS = 12 * 60 * 60 * 1000;

// True when a cold-start link matches one handled recently, so it may be a
// replay rather than a new tap. Such launches ask before starting a trip.
export function isPossibleReplay(
  url: string,
  last: LaunchRecord | null,
  now: number,
): boolean {
  return (
    last !== null &&
    last.url === url &&
    now - last.at >= 0 &&
    now - last.at < LAUNCH_REPLAY_WINDOW_MS
  );
}
