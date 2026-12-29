export type Coordinates = {
  latitude: number;
  longitude: number;
};

export type LocationReading = Coordinates & {
  accuracyMeters: number | null;
  speedMetersPerSecond: number | null;
};

export type Destination = Coordinates & {
  placeId: string;
  name: string;
  address: string;
};

export type TripStatus = 'tracking' | 'ringing' | 'snoozed';

export type ActiveTrip = {
  id: string;
  destination: Destination;
  // Where the trip leg starts, shown as "From → To". Display only.
  origin?: Destination | null;
  radiusMeters: number;
  startedAt: number;
  status: TripStatus;
  // False while the trip started inside the alarm radius and the user has not
  // yet left it; the alarm only rings on entering the radius while armed.
  alarmArmed: boolean;
  initialDistanceMeters: number | null;
  lastDistanceMeters: number | null;
  lastLocation: Coordinates | null;
  lastUpdatedAt: number | null;
  lastAccuracyMeters: number | null;
  lastReliableUpdateAt: number | null;
  lastProgressNotificationAt: number | null;
  alarmTriggeredAt: number | null;
  snoozedUntil: number | null;
};

export type CommutePeriod = 'am' | 'pm';

export type CommuteLeg = {
  from: Destination;
  to: Destination;
};

export type CommuteLegs = {
  am: CommuteLeg;
  pm: CommuteLeg;
  // When true the PM leg is always the AM leg reversed.
  pmIsReverse: boolean;
};

export type SavedRoute = {
  id: string;
  label: string;
  // When set, the route is a two-way commute between origin and destination.
  // Kept equal to the AM leg so routes saved before AM/PM legs still work.
  origin?: Destination;
  destination: Destination;
  radiusMeters: number;
  createdAt: number;
  legs?: CommuteLegs;
  // Shown first on the home-screen widget and app shortcuts.
  favorite?: boolean;
};

export type PlaceSuggestion = {
  placeId: string;
  primaryText: string;
  secondaryText: string;
  fullText: string;
  latitude: number;
  longitude: number;
};

export type AlarmTestResult = {
  kind: 'foreground' | 'screen-off';
  status: 'scheduled' | 'completed';
  timestamp: number;
};
