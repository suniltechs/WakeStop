import * as Location from 'expo-location';
import { DeviceEventEmitter } from 'react-native';

import {
  BACKGROUND_LOCATION_TASK,
  SNOOZE_DURATION_MS,
} from '../constants';
import type {
  ActiveTrip,
  Coordinates,
  Destination,
} from '../types';
import { haversineDistanceMeters } from '../utils/distance';
import { createId } from '../utils/id';
import { initialAlarmArmed } from '../utils/tripStatus';
import {
  dismissTripNotifications,
  requestNotificationPermission,
} from './notifications';
import {
  clearActiveTrip,
  getActiveTrip,
  setActiveTrip,
  setWidgetStopConfirmTripId,
} from './storage';
import { refreshCommuteWidget } from './widget';

// Emitted whenever a trip stops. Stops from the widget run outside the app's
// UI, so the app listens to close a ringing alarm screen and its sound.
export const TRIP_STOPPED_EVENT = 'wakestop:trip-stopped';

export type TripStartResult = {
  trip: ActiveTrip;
  backgroundEnabled: boolean;
  notificationsEnabled: boolean;
};

export async function requestTripPermissions(): Promise<{
  foreground: boolean;
  background: boolean;
  notifications: boolean;
}> {
  const foregroundResult = await Location.requestForegroundPermissionsAsync();
  if (!foregroundResult.granted) {
    return { foreground: false, background: false, notifications: false };
  }

  const notifications = await requestNotificationPermission();
  const backgroundResult =
    await Location.requestBackgroundPermissionsAsync().catch(() => null);

  return {
    foreground: true,
    background: backgroundResult?.granted ?? false,
    notifications,
  };
}

export async function startTrip(
  destination: Destination,
  radiusMeters: number,
  origin: Destination | null = null,
): Promise<TripStartResult> {
  const permissions = await requestTripPermissions();
  if (!permissions.foreground) {
    throw new Error(
      'Precise location permission is required to calculate the distance to your stop.',
    );
  }

  const servicesEnabled = await Location.hasServicesEnabledAsync();
  if (!servicesEnabled) {
    throw new Error('Turn on Location Services before starting a trip.');
  }

  const position = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.High,
  });
  const current: Coordinates = {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
  };
  const initialDistanceMeters = haversineDistanceMeters(current, destination);
  // Starting inside the radius must not ring; arm once the user has left.
  const alarmArmed = initialAlarmArmed(initialDistanceMeters, radiusMeters);
  const now = Date.now();
  const trip: ActiveTrip = {
    id: createId('trip'),
    destination,
    origin,
    radiusMeters,
    startedAt: now,
    status: 'tracking',
    alarmArmed,
    initialDistanceMeters,
    lastDistanceMeters: initialDistanceMeters,
    lastLocation: current,
    lastUpdatedAt: now,
    lastAccuracyMeters: position.coords.accuracy,
    lastReliableUpdateAt: now,
    lastProgressNotificationAt: null,
    alarmTriggeredAt: null,
    snoozedUntil: null,
  };

  await setActiveTrip(trip);
  void refreshCommuteWidget();

  if (permissions.background) {
    await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 10_000,
      distanceInterval: 25,
      deferredUpdatesDistance: 50,
      deferredUpdatesInterval: 15_000,
      activityType: Location.ActivityType.OtherNavigation,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'WakeStop trip is armed',
        notificationBody: alarmArmed
          ? `Tracking your distance to ${destination.name}.`
          : `Waiting to leave the ${destination.name} area before arming.`,
        notificationColor: '#14213D',
        killServiceOnDestroy: false,
      },
    });
  }

  return {
    trip,
    backgroundEnabled: permissions.background,
    notificationsEnabled: permissions.notifications,
  };
}

export async function stopTrip(): Promise<void> {
  const trip = await getActiveTrip();
  const isTracking =
    await Location.hasStartedLocationUpdatesAsync(
      BACKGROUND_LOCATION_TASK,
    ).catch(() => false);

  if (isTracking) {
    await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
  }

  await dismissTripNotifications(trip?.id);
  await clearActiveTrip();
  await setWidgetStopConfirmTripId(null);
  DeviceEventEmitter.emit(TRIP_STOPPED_EVENT);
  void refreshCommuteWidget();
}

export async function snoozeTrip(): Promise<ActiveTrip | null> {
  const trip = await getActiveTrip();
  if (!trip) return null;

  const nextTrip: ActiveTrip = {
    ...trip,
    status: 'snoozed',
    snoozedUntil: Date.now() + SNOOZE_DURATION_MS,
    alarmTriggeredAt: null,
  };
  await dismissTripNotifications(trip.id);
  await setActiveTrip(nextTrip);
  void refreshCommuteWidget();
  return nextTrip;
}
