import type {
  CommuteLeg,
  CommuteLegs,
  CommutePeriod,
  Coordinates,
  SavedRoute,
} from '../types';
import { haversineDistanceMeters } from './distance';
import { alarmRearmDistanceMeters } from './tripStatus';

const LIKELY_LEG_MIN_METERS = 2_000;
const LIKELY_LEG_RADIUS_MULTIPLIER = 3;
const PM_START_HOUR = 12;

export type LegSuggestion = {
  period: CommutePeriod;
  reason: 'location' | 'time';
};

export function reverseLeg(leg: CommuteLeg): CommuteLeg {
  return { from: leg.to, to: leg.from };
}

// Returns the AM/PM legs of a two-way route. Routes saved before AM/PM legs
// existed read as AM = origin → destination and PM = the reverse.
export function getCommuteLegs(
  route: Pick<SavedRoute, 'origin' | 'destination' | 'legs'>,
): CommuteLegs | null {
  if (route.legs) {
    return route.legs.pmIsReverse
      ? { ...route.legs, pm: reverseLeg(route.legs.am) }
      : route.legs;
  }
  if (!route.origin) return null;

  const am = { from: route.origin, to: route.destination };
  return { am, pm: reverseLeg(am), pmIsReverse: true };
}

export function defaultCommuteLabel(am: CommuteLeg): string {
  return `${am.from.name} ↔ ${am.to.name}`;
}

// Builds a saved commute, keeping origin/destination equal to the AM leg.
export function buildCommuteRoute({
  id,
  label,
  legs,
  radiusMeters,
  favorite,
  createdAt,
}: {
  id: string;
  label?: string;
  legs: CommuteLegs;
  radiusMeters: number;
  favorite: boolean;
  createdAt: number;
}): SavedRoute {
  const normalizedLegs = legs.pmIsReverse
    ? { ...legs, pm: reverseLeg(legs.am) }
    : legs;
  return {
    id,
    label: label?.trim() || defaultCommuteLabel(normalizedLegs.am),
    origin: normalizedLegs.am.from,
    destination: normalizedLegs.am.to,
    radiusMeters,
    createdAt,
    legs: normalizedLegs,
    favorite,
  };
}

// A leg only works when leaving its start is enough to arm the alarm for its
// end, so the two endpoints must be farther apart than the rearm distance.
export function legEndpointsAreDistinct(
  leg: CommuteLeg,
  radiusMeters: number,
): boolean {
  return (
    haversineDistanceMeters(leg.from, leg.to) >
    alarmRearmDistanceMeters(radiusMeters)
  );
}

// Suggests the leg to start now. Being clearly near one leg's start wins;
// otherwise the time of day decides (AM before noon, PM after).
export function pickCurrentLeg(
  legs: CommuteLegs,
  radiusMeters: number,
  now: Date,
  current: Coordinates | null | undefined,
): LegSuggestion {
  if (current) {
    const toAmStart = haversineDistanceMeters(current, legs.am.from);
    const toPmStart = haversineDistanceMeters(current, legs.pm.from);
    const nearer = Math.min(toAmStart, toPmStart);
    const farther = Math.max(toAmStart, toPmStart);
    const threshold = Math.max(
      LIKELY_LEG_MIN_METERS,
      radiusMeters * LIKELY_LEG_RADIUS_MULTIPLIER,
    );
    if (nearer <= threshold && nearer * 2 <= farther) {
      return {
        period: toAmStart < toPmStart ? 'am' : 'pm',
        reason: 'location',
      };
    }
  }

  return {
    period: now.getHours() < PM_START_HOUR ? 'am' : 'pm',
    reason: 'time',
  };
}

// Two-way commutes in widget/shortcut order: favorites first, then newest.
export function featuredCommutes(routes: SavedRoute[]): SavedRoute[] {
  return routes
    .filter((route) => getCommuteLegs(route) !== null)
    .sort(
      (a, b) =>
        Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)) ||
        b.createdAt - a.createdAt,
    );
}

export function periodLabel(period: CommutePeriod): string {
  return period === 'am' ? 'AM' : 'PM';
}
