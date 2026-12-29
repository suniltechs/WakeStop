import assert from 'node:assert/strict';
import test from 'node:test';

import {
  describeTripForWidget,
  widgetSizeForHeight,
} from '../src/widget/tripWidgetModel.ts';

const place = (placeId, name) => ({
  placeId,
  name,
  address: '',
  latitude: 0,
  longitude: 0,
});

const trip = (overrides = {}) => ({
  id: 'trip-1',
  destination: place('college', 'Guru Nanak College'),
  origin: place('textiles', 'Jeyachandran Textiles'),
  radiusMeters: 500,
  startedAt: 0,
  status: 'tracking',
  alarmArmed: true,
  initialDistanceMeters: 9_000,
  lastDistanceMeters: 3_240,
  lastLocation: null,
  lastUpdatedAt: 0,
  lastAccuracyMeters: null,
  lastReliableUpdateAt: 0,
  lastProgressNotificationAt: null,
  alarmTriggeredAt: null,
  snoozedUntil: null,
  ...overrides,
});

test('an armed trip shows the stop, distance, and Open/Stop', () => {
  assert.deepEqual(describeTripForWidget(trip(), false), {
    tone: 'armed',
    pill: 'ARMED',
    eyebrow: 'Rings near',
    title: 'Guru Nanak College',
    detail: '3.2 km to go · from Jeyachandran Textiles',
    actions: 'open-stop',
  });
});

test('a trip without a fix or origin says it is locating', () => {
  const model = describeTripForWidget(
    trip({ lastDistanceMeters: null, origin: null }),
    false,
  );
  assert.equal(model.detail, 'Locating…');
});

test('a trip started at its destination shows the waiting state', () => {
  const model = describeTripForWidget(trip({ alarmArmed: false }), false);
  assert.equal(model.tone, 'waiting');
  assert.equal(model.pill, 'WAITING');
  assert.equal(model.detail, 'Arms once you leave this area');
  assert.equal(model.actions, 'open-stop');
});

test('the first Stop tap asks for confirmation', () => {
  const model = describeTripForWidget(trip(), true);
  assert.equal(model.eyebrow, 'Stop this trip?');
  assert.equal(model.actions, 'confirm-stop');
  assert.equal(model.pill, 'ARMED');
});

test('a ringing alarm offers Dismiss and never asks to confirm', () => {
  for (const confirming of [false, true]) {
    const model = describeTripForWidget(trip({ status: 'ringing' }), confirming);
    assert.equal(model.tone, 'ringing');
    assert.equal(model.actions, 'open-dismiss');
  }
});

test('a snoozed alarm keeps Stop available', () => {
  const model = describeTripForWidget(trip({ status: 'snoozed' }), false);
  assert.equal(model.pill, 'SNOOZED');
  assert.equal(model.actions, 'open-stop');
});

test('the widget layout follows the height the launcher reports', () => {
  assert.equal(widgetSizeForHeight(110), 'compact');
  assert.equal(widgetSizeForHeight(149), 'compact');
  assert.equal(widgetSizeForHeight(150), 'regular');
  assert.equal(widgetSizeForHeight(229), 'regular');
  assert.equal(widgetSizeForHeight(230), 'tall');
  assert.equal(widgetSizeForHeight(undefined), 'regular');
  assert.equal(widgetSizeForHeight(0), 'regular');
});
