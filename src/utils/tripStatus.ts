import {
  ALARM_REARM_MARGIN_RATIO,
  ALARM_REARM_MIN_MARGIN_METERS,
} from '../constants';
import type { TripStatus } from '../types';

export type AlarmStateInput = {
  status: TripStatus;
  alarmArmed: boolean;
  distanceMeters: number;
  radiusMeters: number;
  snoozedUntil: number | null;
  now: number;
};

export type ResolvedAlarmState = {
  status: TripStatus;
  alarmArmed: boolean;
  shouldAlarm: boolean;
  snoozeIsActive: boolean;
};

// Distance the user must exceed before an unarmed trip arms. The margin keeps
// GPS jitter at the radius boundary from arming the alarm falsely.
export function alarmRearmDistanceMeters(radiusMeters: number): number {
  return (
    radiusMeters +
    Math.max(
      ALARM_REARM_MIN_MARGIN_METERS,
      radiusMeters * ALARM_REARM_MARGIN_RATIO,
    )
  );
}

// A trip that starts outside the radius is armed at once, so it rings on the
// first entry. Only a trip that starts inside must travel past the rearm
// distance first.
export function initialAlarmArmed(
  initialDistanceMeters: number,
  radiusMeters: number,
): boolean {
  return initialDistanceMeters > radiusMeters;
}

// The alarm is edge-triggered: it rings when an armed trip enters the radius.
// A trip that starts inside the radius stays unarmed until the user leaves,
// so it can never ring at the stop the user is departing from.
export function resolveAlarmState({
  status,
  alarmArmed,
  distanceMeters,
  radiusMeters,
  snoozedUntil,
  now,
}: AlarmStateInput): ResolvedAlarmState {
  if (status === 'ringing') {
    return {
      status: 'ringing',
      alarmArmed,
      shouldAlarm: false,
      snoozeIsActive: false,
    };
  }

  const snoozeIsActive = snoozedUntil !== null && snoozedUntil > now;
  if (snoozeIsActive) {
    return {
      status: 'snoozed',
      alarmArmed,
      shouldAlarm: false,
      snoozeIsActive: true,
    };
  }

  if (!alarmArmed) {
    return {
      status: 'tracking',
      alarmArmed: distanceMeters > alarmRearmDistanceMeters(radiusMeters),
      shouldAlarm: false,
      snoozeIsActive: false,
    };
  }

  if (distanceMeters <= radiusMeters) {
    return {
      status: 'ringing',
      alarmArmed,
      shouldAlarm: true,
      snoozeIsActive: false,
    };
  }

  return {
    status: 'tracking',
    alarmArmed,
    shouldAlarm: false,
    snoozeIsActive: false,
  };
}
