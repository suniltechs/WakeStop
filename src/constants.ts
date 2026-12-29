export const BACKGROUND_LOCATION_TASK = 'wakestop-background-location';
export const ACTIVE_TRIP_STORAGE_KEY = '@wakestop/active-trip-v1';
export const SAVED_ROUTES_STORAGE_KEY = '@wakestop/saved-routes-v1';
export const ALARM_TEST_RESULT_STORAGE_KEY = '@wakestop/alarm-test-result-v1';
export const LAST_LAUNCH_STORAGE_KEY = '@wakestop/last-launch-v1';
export const WIDGET_STOP_CONFIRM_STORAGE_KEY =
  '@wakestop/widget-stop-confirm-v1';

// Android channel sounds cannot change after creation, so a new alarm sound
// needs a new channel id; the previous channel is deleted on startup.
export const ARRIVAL_CHANNEL_ID = 'arrival-alarm-v2';
export const LEGACY_ARRIVAL_CHANNEL_IDS = ['arrival-alarm'];
export const PROGRESS_CHANNEL_ID = 'trip-progress';
export const ALARM_CATEGORY_ID = 'arrival';
export const RELIABILITY_TEST_CATEGORY_ID = 'reliability-test';
export const DISMISS_ACTION_ID = 'dismiss';
export const SNOOZE_ACTION_ID = 'snooze';
export const TEST_CONFIRMED_ACTION_ID = 'test-confirmed';
export const PROGRESS_NOTIFICATION_ID = 'wakestop-progress';

export const DEFAULT_RADIUS_METERS = 500;
export const SNOOZE_DURATION_MS = 5 * 60 * 1000;
export const ALARM_SOUND_FILE = 'near_to_the_stop.wav';
export const SCREEN_OFF_TEST_DELAY_SECONDS = 8;

// After a trip starts inside the alarm radius, the user must travel this far
// beyond the radius before the alarm can ring on the next entry.
export const ALARM_REARM_MIN_MARGIN_METERS = 150;
export const ALARM_REARM_MARGIN_RATIO = 0.2;
