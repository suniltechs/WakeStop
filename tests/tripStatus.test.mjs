import assert from 'node:assert/strict';
import test from 'node:test';

import { haversineDistanceMeters } from '../src/utils/distance.ts';
import {
  alarmRearmDistanceMeters,
  initialAlarmArmed,
  resolveAlarmState,
} from '../src/utils/tripStatus.ts';

const GUINDY = { placeId: 'guindy', name: 'Guindy', address: '', latitude: 13.0067, longitude: 80.2206 };
const TAMBARAM = { placeId: 'tambaram', name: 'Tambaram', address: '', latitude: 12.9249, longitude: 80.1 };
const RADIUS = 500;

const input = (overrides) => ({
  status: 'tracking',
  alarmArmed: true,
  distanceMeters: 5_000,
  radiusMeters: RADIUS,
  snoozedUntil: null,
  now: 1_000,
  ...overrides,
});

// Replays a straight-line ride the way startTrip and processTripLocation do,
// returning the step index where the alarm first rang, or null.
function ride(from, to, destination, steps = 200) {
  const point = (step) => ({
    latitude: from.latitude + ((to.latitude - from.latitude) * step) / steps,
    longitude: from.longitude + ((to.longitude - from.longitude) * step) / steps,
  });
  let status = 'tracking';
  let alarmArmed = initialAlarmArmed(
    haversineDistanceMeters(from, destination),
    RADIUS,
  );

  for (let step = 0; step <= steps; step += 1) {
    const state = resolveAlarmState(
      input({
        status,
        alarmArmed,
        distanceMeters: haversineDistanceMeters(point(step), destination),
      }),
    );
    if (state.shouldAlarm) return step;
    status = state.status;
    alarmArmed = state.alarmArmed;
  }
  return null;
}

test('rearm distance adds a margin beyond the radius', () => {
  assert.equal(alarmRearmDistanceMeters(100), 250);
  assert.equal(alarmRearmDistanceMeters(500), 650);
  assert.equal(alarmRearmDistanceMeters(2_000), 2_400);
});

test('a trip starting outside the radius is armed at once', () => {
  assert.equal(initialAlarmArmed(501, 500), true);
  assert.equal(initialAlarmArmed(600, 500), true);
  assert.equal(initialAlarmArmed(500, 500), false);
  assert.equal(initialAlarmArmed(100, 500), false);
});

test('a short trip starting between the radius and rearm distance still rings', () => {
  // 600 m out with a 500 m radius: inside the rearm margin but outside the radius.
  const start = { latitude: TAMBARAM.latitude + 600 / 111_195, longitude: TAMBARAM.longitude };
  assert.notEqual(ride(start, TAMBARAM, TAMBARAM), null);
});

test('an armed trip rings on entering the radius', () => {
  assert.deepEqual(resolveAlarmState(input({ distanceMeters: 400 })), {
    status: 'ringing',
    alarmArmed: true,
    shouldAlarm: true,
    snoozeIsActive: false,
  });
});

test('an armed trip outside the radius keeps tracking', () => {
  assert.deepEqual(resolveAlarmState(input({ distanceMeters: 501 })), {
    status: 'tracking',
    alarmArmed: true,
    shouldAlarm: false,
    snoozeIsActive: false,
  });
});

test('a trip started inside the radius does not ring', () => {
  assert.deepEqual(
    resolveAlarmState(input({ alarmArmed: false, distanceMeters: 100 })),
    {
      status: 'tracking',
      alarmArmed: false,
      shouldAlarm: false,
      snoozeIsActive: false,
    },
  );
});

test('an unarmed trip stays unarmed until beyond the rearm distance', () => {
  assert.equal(
    resolveAlarmState(input({ alarmArmed: false, distanceMeters: 600 }))
      .alarmArmed,
    false,
  );
  assert.equal(
    resolveAlarmState(input({ alarmArmed: false, distanceMeters: 650 }))
      .alarmArmed,
    false,
  );

  const armed = resolveAlarmState(
    input({ alarmArmed: false, distanceMeters: 651 }),
  );
  assert.equal(armed.alarmArmed, true);
  assert.equal(armed.shouldAlarm, false);
});

test('an active alarm stays ringing on later GPS updates', () => {
  assert.deepEqual(
    resolveAlarmState(input({ status: 'ringing', distanceMeters: 300 })),
    {
      status: 'ringing',
      alarmArmed: true,
      shouldAlarm: false,
      snoozeIsActive: false,
    },
  );
});

test('snooze suppresses the alarm until it expires', () => {
  assert.deepEqual(
    resolveAlarmState(
      input({ status: 'snoozed', distanceMeters: 100, snoozedUntil: 2_000 }),
    ),
    {
      status: 'snoozed',
      alarmArmed: true,
      shouldAlarm: false,
      snoozeIsActive: true,
    },
  );
  assert.deepEqual(
    resolveAlarmState(
      input({
        status: 'snoozed',
        distanceMeters: 100,
        snoozedUntil: 2_000,
        now: 2_001,
      }),
    ),
    {
      status: 'ringing',
      alarmArmed: true,
      shouldAlarm: true,
      snoozeIsActive: false,
    },
  );
});

test('snooze expiring outside the radius returns to armed tracking', () => {
  assert.deepEqual(
    resolveAlarmState(
      input({
        status: 'snoozed',
        distanceMeters: 900,
        snoozedUntil: 2_000,
        now: 2_001,
      }),
    ),
    {
      status: 'tracking',
      alarmArmed: true,
      shouldAlarm: false,
      snoozeIsActive: false,
    },
  );
});

test('morning leg Guindy → Tambaram rings only near Tambaram', () => {
  const step = ride(GUINDY, TAMBARAM, TAMBARAM);
  assert.notEqual(step, null);
  assert.ok(step > 190, `rang too early at step ${step}`);
});

test('evening leg Tambaram → Guindy rings only near Guindy', () => {
  const step = ride(TAMBARAM, GUINDY, GUINDY);
  assert.notEqual(step, null);
  assert.ok(step > 190, `rang too early at step ${step}`);
});

test('the wrong leg armed at its own destination never rings while leaving', () => {
  assert.equal(ride(GUINDY, TAMBARAM, GUINDY), null);
  assert.equal(ride(TAMBARAM, GUINDY, TAMBARAM), null);
});
