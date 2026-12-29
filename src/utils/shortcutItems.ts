import type { CommutePeriod, SavedRoute } from '../types';
import {
  featuredCommutes,
  getCommuteLegs,
  periodLabel,
  pickCurrentLeg,
} from './commute';
import { buildStartLegUrl } from './launchAction';

export type CommuteShortcut = {
  id: string;
  title: string;
  url: string;
};

const MAX_COMMUTES = 2;

// Launcher shortcuts for the top commutes, two per commute, with the leg to
// take now listed first. Launchers show about four, so cap at two commutes.
export function buildCommuteShortcuts(
  routes: SavedRoute[],
  now: Date,
): CommuteShortcut[] {
  return featuredCommutes(routes)
    .slice(0, MAX_COMMUTES)
    .flatMap((route) => {
      const legs = getCommuteLegs(route);
      if (!legs) return [];

      const current = pickCurrentLeg(legs, route.radiusMeters, now, null);
      const order: CommutePeriod[] =
        current.period === 'am' ? ['am', 'pm'] : ['pm', 'am'];
      return order.map((period) => ({
        id: `${route.id}:${period}`,
        title: `${periodLabel(period)} → ${legs[period].to.name}`,
        url: buildStartLegUrl(route.id, period),
      }));
    });
}
