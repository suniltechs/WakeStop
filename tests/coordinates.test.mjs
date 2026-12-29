import assert from 'node:assert/strict';
import test from 'node:test';

import { parseCoordinateInput } from '../src/utils/coordinates.ts';

const close = (actual, expected) => {
  assert.ok(actual, 'expected coordinates');
  assert.ok(Math.abs(actual.latitude - expected.latitude) < 1e-4);
  assert.ok(Math.abs(actual.longitude - expected.longitude) < 1e-4);
};

test('decimal latitude and longitude in common separators', () => {
  const expected = { latitude: 13.0382, longitude: 80.1565 };
  assert.deepEqual(parseCoordinateInput('13.0382, 80.1565'), expected);
  assert.deepEqual(parseCoordinateInput('13.0382,80.1565'), expected);
  assert.deepEqual(parseCoordinateInput('  13.0382 80.1565  '), expected);
  assert.deepEqual(parseCoordinateInput('13.0382; 80.1565'), expected);
  assert.deepEqual(parseCoordinateInput('13.0382°, 80.1565°'), expected);
});

test('negative values and signs', () => {
  assert.deepEqual(parseCoordinateInput('-33.8688, 151.2093'), {
    latitude: -33.8688,
    longitude: 151.2093,
  });
  assert.deepEqual(parseCoordinateInput('40.7128, -74.006'), {
    latitude: 40.7128,
    longitude: -74.006,
  });
});

test('hemisphere letters set the sign and may come in either order', () => {
  close(parseCoordinateInput('13.0382 N, 80.1565 E'), {
    latitude: 13.0382,
    longitude: 80.1565,
  });
  close(parseCoordinateInput('N13.0382 E80.1565'), {
    latitude: 13.0382,
    longitude: 80.1565,
  });
  close(parseCoordinateInput('33.8688° S, 151.2093° E'), {
    latitude: -33.8688,
    longitude: 151.2093,
  });
  close(parseCoordinateInput('80.1565E 13.0382N'), {
    latitude: 13.0382,
    longitude: 80.1565,
  });
});

test('degrees, minutes, and seconds', () => {
  close(parseCoordinateInput('13°02\'17.5"N 80°09\'23.4"E'), {
    latitude: 13.038194,
    longitude: 80.1565,
  });
  close(parseCoordinateInput('13° 02′ N, 80° 09′ E'), {
    latitude: 13.033333,
    longitude: 80.15,
  });
});

test('map links and geo URIs', () => {
  const expected = { latitude: 13.0382, longitude: 80.1565 };
  assert.deepEqual(
    parseCoordinateInput(
      'https://www.google.com/maps/place/Tambaram/@13.0382,80.1565,15z',
    ),
    expected,
  );
  assert.deepEqual(
    parseCoordinateInput('https://maps.google.com/?q=13.0382,80.1565'),
    expected,
  );
  assert.deepEqual(
    parseCoordinateInput('https://maps.google.com/?q=13.0382%2C80.1565'),
    expected,
  );
  assert.deepEqual(parseCoordinateInput('geo:13.0382,80.1565'), expected);
});

test('out-of-range values are rejected', () => {
  assert.equal(parseCoordinateInput('91.0, 80.0'), null);
  assert.equal(parseCoordinateInput('13.0, 181.0'), null);
  assert.equal(parseCoordinateInput('13°61\'N 80°09\'E'), null);
});

test('addresses and ambiguous text fall through to place search', () => {
  assert.equal(parseCoordinateInput(''), null);
  assert.equal(parseCoordinateInput('Tambaram'), null);
  assert.equal(parseCoordinateInput('12 Main Street'), null);
  assert.equal(parseCoordinateInput('12 45'), null);
  assert.equal(parseCoordinateInput('13.0382'), null);
  assert.equal(parseCoordinateInput('13.0382 N, 80.1565'), null);
  assert.equal(parseCoordinateInput('13.0 N, 80.0 S'), null);
  assert.equal(parseCoordinateInput('-13.0 N, 80.0 E'), null);
});
