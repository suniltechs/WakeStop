import type { ActiveTrip } from '../types';
import { formatDistance } from '../utils/distance';

export type TripWidgetTone = 'armed' | 'waiting' | 'ringing' | 'snoozed';

// Which buttons the trip widget shows along its bottom edge.
export type TripWidgetActions =
  | 'open-stop' // Open WakeStop · Stop
  | 'confirm-stop' // Keep · Yes, stop
  | 'open-dismiss'; // Open WakeStop · Dismiss (alarm ringing)

export type TripWidgetModel = {
  tone: TripWidgetTone;
  pill: string;
  eyebrow: string;
  title: string;
  detail: string;
  actions: TripWidgetActions;
};

function distanceDetail(trip: ActiveTrip): string {
  const distance =
    trip.lastDistanceMeters === null
      ? 'Locating…'
      : `${formatDistance(trip.lastDistanceMeters)} to go`;
  return trip.origin ? `${distance} · from ${trip.origin.name}` : distance;
}

// Describes an active trip for the home-screen widget. `confirmingStop` is
// set after the first tap on Stop, so a stray tap never ends a trip.
export function describeTripForWidget(
  trip: ActiveTrip,
  confirmingStop: boolean,
): TripWidgetModel {
  const title = trip.destination.name;

  if (trip.status === 'ringing') {
    return {
      tone: 'ringing',
      pill: 'RINGING',
      eyebrow: 'Wake up! Your stop is close',
      title,
      detail: distanceDetail(trip),
      actions: 'open-dismiss',
    };
  }

  const tone: TripWidgetTone =
    trip.status === 'snoozed'
      ? 'snoozed'
      : trip.alarmArmed
        ? 'armed'
        : 'waiting';
  const pill = tone.toUpperCase();

  if (confirmingStop) {
    return {
      tone,
      pill,
      eyebrow: 'Stop this trip?',
      title,
      detail: "The alarm won't ring for this stop.",
      actions: 'confirm-stop',
    };
  }

  if (tone === 'snoozed') {
    return {
      tone,
      pill,
      eyebrow: 'Alarm snoozed · rings again soon',
      title,
      detail: distanceDetail(trip),
      actions: 'open-stop',
    };
  }

  if (tone === 'waiting') {
    return {
      tone,
      pill,
      eyebrow: 'Rings near',
      title,
      detail: 'Arms once you leave this area',
      actions: 'open-stop',
    };
  }

  return {
    tone,
    pill,
    eyebrow: 'Rings near',
    title,
    detail: distanceDetail(trip),
    actions: 'open-stop',
  };
}

export type WidgetSize = 'compact' | 'regular' | 'tall';

// Launchers report the widget's size in dp. A 4×1 cell is roughly 110–140 dp
// tall and 4×3 roughly 250+, so these bands pick a layout that fills the
// space without leaving a gap. An unknown size gets the default layout.
export function widgetSizeForHeight(heightDp: number | undefined): WidgetSize {
  if (!heightDp || !Number.isFinite(heightDp)) return 'regular';
  if (heightDp < 150) return 'compact';
  if (heightDp >= 230) return 'tall';
  return 'regular';
}

// Custom widget click actions, handled headlessly by widgetTaskHandler.
export const WIDGET_STOP_ACTION = 'STOP_TRIP';
export const WIDGET_CONFIRM_STOP_ACTION = 'CONFIRM_STOP_TRIP';
export const WIDGET_CANCEL_STOP_ACTION = 'CANCEL_STOP_TRIP';
