import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  ACTIVE_TRIP_STORAGE_KEY,
  ALARM_TEST_RESULT_STORAGE_KEY,
  LAST_LAUNCH_STORAGE_KEY,
  SAVED_ROUTES_STORAGE_KEY,
  WIDGET_STOP_CONFIRM_STORAGE_KEY,
} from '../constants';
import type {
  ActiveTrip,
  AlarmTestResult,
  SavedRoute,
} from '../types';
import type { LaunchRecord } from '../utils/launchAction';

async function readJson<T>(key: string, fallback: T): Promise<T> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return fallback;

  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function getActiveTrip(): Promise<ActiveTrip | null> {
  const trip = await readJson<ActiveTrip | null>(ACTIVE_TRIP_STORAGE_KEY, null);
  if (!trip) return null;

  return {
    ...trip,
    // Trips saved before edge-triggered alarms keep ringing on entry.
    alarmArmed: trip.alarmArmed ?? true,
    lastAccuracyMeters: trip.lastAccuracyMeters ?? null,
    lastReliableUpdateAt: trip.lastReliableUpdateAt ?? trip.lastUpdatedAt,
  };
}

export async function setActiveTrip(trip: ActiveTrip): Promise<void> {
  await AsyncStorage.setItem(ACTIVE_TRIP_STORAGE_KEY, JSON.stringify(trip));
}

export async function clearActiveTrip(): Promise<void> {
  await AsyncStorage.removeItem(ACTIVE_TRIP_STORAGE_KEY);
}

export function getSavedRoutes(): Promise<SavedRoute[]> {
  return readJson<SavedRoute[]>(SAVED_ROUTES_STORAGE_KEY, []);
}

export async function setSavedRoutes(routes: SavedRoute[]): Promise<void> {
  await AsyncStorage.setItem(SAVED_ROUTES_STORAGE_KEY, JSON.stringify(routes));
}

// A two-way route A ↔ B matches B ↔ A with the same radius.
function isSameRoute(a: SavedRoute, b: SavedRoute): boolean {
  if (a.radiusMeters !== b.radiusMeters) return false;

  const aOrigin = a.origin?.placeId ?? null;
  const bOrigin = b.origin?.placeId ?? null;
  const aDestination = a.destination.placeId;
  const bDestination = b.destination.placeId;

  if (aOrigin === bOrigin && aDestination === bDestination) return true;
  return (
    aOrigin !== null &&
    bOrigin !== null &&
    aOrigin === bDestination &&
    aDestination === bOrigin
  );
}

export async function addSavedRoute(route: SavedRoute): Promise<SavedRoute[]> {
  const routes = await getSavedRoutes();
  const duplicateIndex = routes.findIndex((candidate) =>
    isSameRoute(candidate, route),
  );

  const nextRoutes =
    duplicateIndex >= 0
      ? routes.map((candidate, index) =>
          index === duplicateIndex ? route : candidate,
        )
      : [route, ...routes];

  await setSavedRoutes(nextRoutes);
  return nextRoutes;
}

// Replaces a route by id, keeping its position, or adds it at the top.
// Only one commute can be the widget favorite at a time.
export async function upsertSavedRoute(
  route: SavedRoute,
): Promise<SavedRoute[]> {
  const routes = (await getSavedRoutes()).map((candidate) =>
    route.favorite && candidate.favorite && candidate.id !== route.id
      ? { ...candidate, favorite: false }
      : candidate,
  );
  const exists = routes.some((candidate) => candidate.id === route.id);
  const nextRoutes = exists
    ? routes.map((candidate) => (candidate.id === route.id ? route : candidate))
    : [route, ...routes];

  await setSavedRoutes(nextRoutes);
  return nextRoutes;
}

export async function removeSavedRoute(id: string): Promise<SavedRoute[]> {
  const routes = await getSavedRoutes();
  const nextRoutes = routes.filter((route) => route.id !== id);
  await setSavedRoutes(nextRoutes);
  return nextRoutes;
}

export function getAlarmTestResult(): Promise<AlarmTestResult | null> {
  return readJson<AlarmTestResult | null>(
    ALARM_TEST_RESULT_STORAGE_KEY,
    null,
  );
}

export async function setAlarmTestResult(
  result: AlarmTestResult,
): Promise<void> {
  await AsyncStorage.setItem(
    ALARM_TEST_RESULT_STORAGE_KEY,
    JSON.stringify(result),
  );
}

export function getLastLaunch(): Promise<LaunchRecord | null> {
  return readJson<LaunchRecord | null>(LAST_LAUNCH_STORAGE_KEY, null);
}

export async function setLastLaunch(record: LaunchRecord): Promise<void> {
  await AsyncStorage.setItem(LAST_LAUNCH_STORAGE_KEY, JSON.stringify(record));
}

// Id of the trip whose Stop button was tapped once on the widget, awaiting
// confirmation. Scoped to a trip so it can never stop a newer one.
export async function getWidgetStopConfirmTripId(): Promise<string | null> {
  return AsyncStorage.getItem(WIDGET_STOP_CONFIRM_STORAGE_KEY);
}

export async function setWidgetStopConfirmTripId(
  tripId: string | null,
): Promise<void> {
  if (tripId) {
    await AsyncStorage.setItem(WIDGET_STOP_CONFIRM_STORAGE_KEY, tripId);
  } else {
    await AsyncStorage.removeItem(WIDGET_STOP_CONFIRM_STORAGE_KEY);
  }
}
