import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildCommuteRoute,
  featuredCommutes,
  getCommuteLegs,
  legEndpointsAreDistinct,
  pickCurrentLeg,
} from '../src/utils/commute.ts';
import {
  buildOpenSavedUrl,
  buildStartLegUrl,
  isPossibleReplay,
  LAUNCH_REPLAY_WINDOW_MS,
  parseLaunchUrl,
} from '../src/utils/launchAction.ts';
import { buildCommuteShortcuts } from '../src/utils/shortcutItems.ts';

const place = (placeId, name, latitude, longitude) => ({
  placeId,
  name,
  address: '',
  latitude,
  longitude,
});

const COLLEGE = place('college', 'Guru Nanak College', 12.9822, 80.2207);
const TEXTILES = place('textiles', 'Jeyachandran Textiles', 12.9175, 80.1923);
const VELACHERY = place('velachery', 'Velachery', 12.9791, 80.2185);
const RADIUS = 500;

const morning = new Date(2026, 9, 26, 8, 0);
const evening = new Date(2026, 9, 26, 18, 0);

const commute = (overrides = {}) =>
  buildCommuteRoute({
    id: 'route-1',
    legs: {
      am: { from: COLLEGE, to: TEXTILES },
      pm: { from: TEXTILES, to: COLLEGE },
      pmIsReverse: true,
    },
    radiusMeters: RADIUS,
    favorite: false,
    createdAt: 1,
    ...overrides,
  });

test('legacy two-way routes read as AM forward and PM reversed', () => {
  const legs = getCommuteLegs({ origin: COLLEGE, destination: TEXTILES });
  assert.deepEqual(legs, {
    am: { from: COLLEGE, to: TEXTILES },
    pm: { from: TEXTILES, to: COLLEGE },
    pmIsReverse: true,
  });
});

test('one-way routes have no commute legs', () => {
  assert.equal(getCommuteLegs({ destination: TEXTILES }), null);
});

test('a reverse PM leg always follows the AM leg', () => {
  const legs = getCommuteLegs({
    destination: TEXTILES,
    legs: {
      am: { from: COLLEGE, to: TEXTILES },
      pm: { from: VELACHERY, to: COLLEGE },
      pmIsReverse: true,
    },
  });
  assert.deepEqual(legs.pm, { from: TEXTILES, to: COLLEGE });
});

test('a custom PM leg is kept when not reversed', () => {
  const route = commute({
    legs: {
      am: { from: COLLEGE, to: TEXTILES },
      pm: { from: TEXTILES, to: VELACHERY },
      pmIsReverse: false,
    },
  });
  assert.deepEqual(getCommuteLegs(route).pm, { from: TEXTILES, to: VELACHERY });
});

test('built commutes keep origin/destination equal to the AM leg', () => {
  const route = commute();
  assert.equal(route.origin, COLLEGE);
  assert.equal(route.destination, TEXTILES);
  assert.equal(route.label, 'Guru Nanak College ↔ Jeyachandran Textiles');
  assert.equal(commute({ label: '  Work  ' }).label, 'Work');
});

test('leg endpoints must be farther apart than the rearm distance', () => {
  assert.equal(
    legEndpointsAreDistinct({ from: COLLEGE, to: TEXTILES }, RADIUS),
    true,
  );
  assert.equal(
    legEndpointsAreDistinct({ from: COLLEGE, to: COLLEGE }, RADIUS),
    false,
  );
});

test('time of day picks AM before noon and PM after', () => {
  const legs = getCommuteLegs(commute());
  assert.deepEqual(pickCurrentLeg(legs, RADIUS, morning, null), {
    period: 'am',
    reason: 'time',
  });
  assert.deepEqual(pickCurrentLeg(legs, RADIUS, evening, null), {
    period: 'pm',
    reason: 'time',
  });
});

test('being at a leg start overrides the time of day', () => {
  const legs = getCommuteLegs(commute());
  assert.deepEqual(pickCurrentLeg(legs, RADIUS, evening, COLLEGE), {
    period: 'am',
    reason: 'location',
  });
  assert.deepEqual(pickCurrentLeg(legs, RADIUS, morning, TEXTILES), {
    period: 'pm',
    reason: 'location',
  });
});

test('an ambiguous location falls back to the time of day', () => {
  const legs = getCommuteLegs(commute());
  const midpoint = {
    latitude: (COLLEGE.latitude + TEXTILES.latitude) / 2,
    longitude: (COLLEGE.longitude + TEXTILES.longitude) / 2,
  };
  assert.equal(pickCurrentLeg(legs, RADIUS, evening, midpoint).reason, 'time');
});

test('featured commutes put favorites first, then newest, and skip one-way stops', () => {
  const oneWay = { id: 'stop', label: 'Stop', destination: TEXTILES, radiusMeters: RADIUS, createdAt: 9 };
  const older = commute({ id: 'older', createdAt: 1 });
  const newer = commute({ id: 'newer', createdAt: 2 });
  const favorite = commute({ id: 'favorite', createdAt: 0, favorite: true });

  assert.deepEqual(
    featuredCommutes([oneWay, older, newer, favorite]).map((route) => route.id),
    ['favorite', 'newer', 'older'],
  );
});

test('start links round-trip through the parser', () => {
  assert.deepEqual(parseLaunchUrl(buildStartLegUrl('route-1', 'am')), {
    kind: 'start-leg',
    routeId: 'route-1',
    period: 'am',
  });
  assert.deepEqual(parseLaunchUrl(buildStartLegUrl('route 2/x', 'pm')), {
    kind: 'start-leg',
    routeId: 'route 2/x',
    period: 'pm',
  });
  assert.deepEqual(parseLaunchUrl(buildOpenSavedUrl()), { kind: 'open-saved' });
});

test('unknown or malformed links are ignored', () => {
  assert.equal(parseLaunchUrl(null), null);
  assert.equal(parseLaunchUrl(''), null);
  assert.equal(parseLaunchUrl('https://example.com/start?route=a&leg=am'), null);
  assert.equal(parseLaunchUrl('wakestop://start?route=a&leg=noon'), null);
  assert.equal(parseLaunchUrl('wakestop://start?leg=am'), null);
  assert.equal(parseLaunchUrl('wakestop://elsewhere'), null);
  assert.equal(
    parseLaunchUrl('exp+wake-stop://expo-development-client/?url=http%3A%2F%2F10.0.0.2'),
    null,
  );
});

test('shortcuts list the current leg first for up to two commutes', () => {
  const routes = [
    commute({ id: 'a', favorite: true }),
    commute({ id: 'b', createdAt: 5 }),
    commute({ id: 'c', createdAt: 3 }),
  ];

  assert.deepEqual(
    buildCommuteShortcuts(routes, morning).map((item) => item.id),
    ['a:am', 'a:pm', 'b:am', 'b:pm'],
  );
  const eveningItems = buildCommuteShortcuts(routes, evening);
  assert.deepEqual(
    eveningItems.map((item) => item.id),
    ['a:pm', 'a:am', 'b:pm', 'b:am'],
  );
  assert.equal(eveningItems[0].title, 'PM → Guru Nanak College');
  assert.equal(eveningItems[0].url, buildStartLegUrl('a', 'pm'));
});

test('a repeated cold-start link within the window may be a replay', () => {
  const url = buildStartLegUrl('route-1', 'am');
  const at = 1_000_000;

  assert.equal(isPossibleReplay(url, null, at), false);
  assert.equal(isPossibleReplay(url, { url, at }, at + 60_000), true);
  assert.equal(
    isPossibleReplay(url, { url, at }, at + LAUNCH_REPLAY_WINDOW_MS),
    false,
  );
  assert.equal(
    isPossibleReplay(url, { url: buildStartLegUrl('route-1', 'pm'), at }, at + 60_000),
    false,
  );
  // A clock that moved backwards is not treated as a replay.
  assert.equal(isPossibleReplay(url, { url, at }, at - 60_000), false);
});
