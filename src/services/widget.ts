import {
  featuredCommutes,
  getCommuteLegs,
  pickCurrentLeg,
} from '../utils/commute';
import type { CommuteWidgetState } from '../widget/CommuteWidget';
import { widgetModuleAvailable } from '../widget/widgetModule';
import {
  getActiveTrip,
  getSavedRoutes,
  getWidgetStopConfirmTripId,
} from './storage';

// Must match the widget name in the react-native-android-widget plugin config.
export const COMMUTE_WIDGET_NAME = 'Commute';

export async function loadCommuteWidgetState(
  now = new Date(),
): Promise<CommuteWidgetState> {
  const [trip, routes, confirmTripId] = await Promise.all([
    getActiveTrip(),
    getSavedRoutes(),
    getWidgetStopConfirmTripId(),
  ]);
  if (trip) {
    return { kind: 'trip', trip, confirmingStop: confirmTripId === trip.id };
  }

  const route = featuredCommutes(routes)[0];
  const legs = route ? getCommuteLegs(route) : null;
  if (!route || !legs) return { kind: 'empty' };

  // The widget has no live location, so it highlights by time of day.
  const { period } = pickCurrentLeg(legs, route.radiusMeters, now, null);
  return { kind: 'commute', route, legs, current: period };
}

// Redraws every WakeStop widget on the home screen. Safe to call from the
// background location task; failures never affect trip tracking.
export async function refreshCommuteWidget(): Promise<void> {
  if (!widgetModuleAvailable) return;

  try {
    const { requestWidgetUpdate } =
      require('react-native-android-widget') as typeof import('react-native-android-widget');
    const { renderCommuteWidget } =
      require('../widget/CommuteWidget') as typeof import('../widget/CommuteWidget');
    const state = await loadCommuteWidgetState();
    await requestWidgetUpdate({
      widgetName: COMMUTE_WIDGET_NAME,
      renderWidget: (widgetInfo) => renderCommuteWidget(state, widgetInfo),
    });
  } catch {
    // The widget is a convenience; tracking must continue regardless.
  }
}
