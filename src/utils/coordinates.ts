import type { Coordinates } from '../types';

type Hemisphere = 'N' | 'S' | 'E' | 'W';

type CoordinateComponent = {
  value: number;
  hemisphere: Hemisphere | null;
  explicit: boolean;
};

const DECIMAL_COMPONENT = String.raw`[NSEW]?\s*[-+]?\d{1,3}(?:\.\d+)?\s*°?\s*[NSEW]?`;
const DMS_COMPONENT = String.raw`[NSEW]?\s*[-+]?\d{1,3}\s*°\s*\d{1,2}\s*['′]\s*(?:\d{1,2}(?:\.\d+)?\s*(?:["″]|'')\s*)?[NSEW]?`;
const SEPARATOR = String.raw`\s*[,;]\s*|\s+`;

const pairPattern = (component: string) =>
  new RegExp(`^\\s*(${component})(?:${SEPARATOR})(${component})\\s*$`, 'i');

const DECIMAL_PAIR = pairPattern(DECIMAL_COMPONENT);
const DMS_PAIR = pairPattern(DMS_COMPONENT);

// Map links carry coordinates as "@lat,lng", "?q=lat,lng", "ll=lat,lng", or
// a "geo:lat,lng" URI.
const LINK_COORDINATES =
  /(?:@|[?&](?:q|query|ll|destination|daddr|center)=|geo:)\s*([-+]?\d{1,3}\.\d+)\s*,\s*([-+]?\d{1,3}\.\d+)/i;

function isValid(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180
  );
}

function parseComponent(text: string): CoordinateComponent | null {
  const hemispheres = text.toUpperCase().match(/[NSEW]/g) ?? [];
  if (hemispheres.length > 1) return null;
  const hemisphere = (hemispheres[0] as Hemisphere | undefined) ?? null;
  const negative = text.includes('-');
  if (hemisphere && negative) return null;

  const parts = (text.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  if (parts.length === 0 || parts.length > 3) return null;
  const [degrees, minutes = 0, seconds = 0] = parts;
  if (minutes >= 60 || seconds >= 60) return null;

  const magnitude = degrees + minutes / 60 + seconds / 3_600;
  const southOrWest = hemisphere === 'S' || hemisphere === 'W';
  return {
    value: negative || southOrWest ? -magnitude : magnitude,
    hemisphere,
    // Two bare integers ("12 45") are more likely an address than a point.
    explicit: Boolean(hemisphere) || text.includes('°') || text.includes('.'),
  };
}

function combine(
  first: CoordinateComponent,
  second: CoordinateComponent,
): Coordinates | null {
  if (!first.explicit || !second.explicit) return null;

  let latitude = first.value;
  let longitude = second.value;
  if (first.hemisphere || second.hemisphere) {
    if (!first.hemisphere || !second.hemisphere) return null;
    const firstIsLatitude = 'NS'.includes(first.hemisphere);
    const secondIsLatitude = 'NS'.includes(second.hemisphere);
    if (firstIsLatitude === secondIsLatitude) return null;
    if (!firstIsLatitude) {
      latitude = second.value;
      longitude = first.value;
    }
  }

  return isValid(latitude, longitude) ? { latitude, longitude } : null;
}

function decodeLink(input: string): string {
  try {
    return decodeURIComponent(input);
  } catch {
    return input;
  }
}

// Reads a typed or pasted latitude/longitude, such as "13.0382, 80.1565",
// "13.0382° N, 80.1565° E", "13°02'17.5\"N 80°09'23.4\"E", or a map link.
// Returns null for anything else so normal place search can handle it.
export function parseCoordinateInput(input: string): Coordinates | null {
  const text = input.trim();
  if (!text) return null;

  const link = decodeLink(text).match(LINK_COORDINATES);
  if (link) {
    const latitude = Number(link[1]);
    const longitude = Number(link[2]);
    return isValid(latitude, longitude) ? { latitude, longitude } : null;
  }

  const pair = text.match(DMS_PAIR) ?? text.match(DECIMAL_PAIR);
  if (!pair) return null;

  const first = parseComponent(pair[1]);
  const second = parseComponent(pair[2]);
  return first && second ? combine(first, second) : null;
}
