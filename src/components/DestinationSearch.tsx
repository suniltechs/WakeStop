import { useEffect, useMemo, useState } from 'react';
import * as Location from 'expo-location';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Octicons } from '@react-native-vector-icons/octicons/static';

import type {
  Coordinates,
  Destination,
  PlaceSuggestion,
} from '../types';
import {
  autocompletePlaces,
  destinationFromCoordinates,
  getPlaceDestination,
  GeoapifyConfigurationError,
  reverseGeocodeCoordinates,
} from '../services/geoapify';
import type { AppColors } from '../theme';
import { useAppTheme } from '../themeContext';
import { parseCoordinateInput } from '../utils/coordinates';

// Place-name lookup for typed coordinates is a nicety; never block on it.
const COORDINATE_NAME_TIMEOUT_MS = 4_000;

type Props = {
  value: Destination | null;
  origin?: Coordinates;
  onChange: (destination: Destination | null) => void;
  onOpenMap: () => void;
  placeholder?: string;
};

export function DestinationSearch({
  value,
  origin,
  onChange,
  onOpenMap,
  placeholder = 'Search stop or enter lat, lng',
}: Props) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [resolvingCoordinates, setResolvingCoordinates] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const geoapifyConfigured = useMemo(
    () => Boolean(process.env.EXPO_PUBLIC_GEOAPIFY_API_KEY?.trim()),
    [],
  );
  const typedCoordinates = useMemo(
    () => parseCoordinateInput(query),
    [query],
  );

  useEffect(() => {
    if (
      value ||
      typedCoordinates ||
      !geoapifyConfigured ||
      query.trim().length < 3
    ) {
      setSuggestions([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setError(null);
      autocompletePlaces(
        query,
        origin,
        controller.signal,
      )
        .then(setSuggestions)
        .catch((caught: unknown) => {
          if (caught instanceof Error && caught.name === 'AbortError') return;
          setError(
            caught instanceof GeoapifyConfigurationError ||
              caught instanceof Error
              ? caught.message
              : 'Could not search for places.',
          );
        })
        .finally(() => setLoading(false));
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [geoapifyConfigured, origin, query, typedCoordinates, value]);

  const selectSuggestion = (suggestion: PlaceSuggestion) => {
    setError(null);
    onChange(getPlaceDestination(suggestion));
    setQuery('');
    setSuggestions([]);
  };

  const selectTypedCoordinates = async () => {
    if (!typedCoordinates) return;
    const { latitude, longitude } = typedCoordinates;
    const pinned = destinationFromCoordinates(latitude, longitude);
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      COORDINATE_NAME_TIMEOUT_MS,
    );

    setResolvingCoordinates(true);
    setError(null);
    try {
      const resolved = await reverseGeocodeCoordinates(
        latitude,
        longitude,
        controller.signal,
      ).catch(() => pinned);
      // Keep the exact typed point; only borrow the nearby place name.
      onChange({
        ...pinned,
        name: resolved.name,
        address: resolved.address,
      });
      setQuery('');
      setSuggestions([]);
    } finally {
      clearTimeout(timer);
      setResolvingCoordinates(false);
    }
  };

  const useCurrentLocation = async () => {
    setLocating(true);
    setError(null);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setError(
          'Location permission is required to use your current GPS coordinates.',
        );
        return;
      }

      const servicesEnabled = await Location.hasServicesEnabledAsync();
      if (!servicesEnabled) {
        setError('Turn on Location Services, then try again.');
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      const currentLatitude = position.coords.latitude;
      const currentLongitude = position.coords.longitude;
      const currentDestination = destinationFromCoordinates(
        currentLatitude,
        currentLongitude,
      );

      onChange({
        ...currentDestination,
        placeId: `current-location:${currentDestination.address}`,
        name: 'Current GPS location',
      });
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Could not read your current location.',
      );
    } finally {
      setLocating(false);
    }
  };

  if (value) {
    return (
      <View style={styles.selectedCard}>
        <View style={styles.pin}>
          <Octicons color={colors.white} name="location" size={22} />
        </View>
        <View style={styles.selectedCopy}>
          <Text style={styles.selectedName}>{value.name}</Text>
          <Text style={styles.selectedAddress} numberOfLines={2}>
            {value.address}
          </Text>
          <View style={styles.selectedCoordinates}>
            <Text style={styles.coordinateValue}>
              LAT {value.latitude.toFixed(6)}
            </Text>
            <Text style={styles.coordinateValue}>
              LNG {value.longitude.toFixed(6)}
            </Text>
          </View>
        </View>
        <View style={styles.selectedActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit destination on map"
            hitSlop={8}
            style={({ pressed }) => [
              styles.selectedMapButton,
              pressed && styles.locationActionPressed,
            ]}
            onPress={onOpenMap}
          >
            <Text style={styles.selectedMapButtonText}>Map</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear destination"
            hitSlop={8}
            onPress={() => onChange(null)}
          >
            <Text style={styles.changeText}>Clear</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View>
          <View style={styles.inputShell}>
            <Text style={styles.searchIcon}>⌕</Text>
            <TextInput
              accessibilityLabel="Search destination"
              autoCapitalize="words"
              autoCorrect={false}
              placeholder={
                geoapifyConfigured
                  ? placeholder
                  : 'Enter latitude, longitude'
              }
              placeholderTextColor={colors.muted}
              style={styles.input}
              value={query}
              onChangeText={setQuery}
            />
            {loading ? <ActivityIndicator color={colors.teal} /> : null}
          </View>

          {typedCoordinates ? (
            <View style={styles.results}>
              <Pressable
                accessibilityRole="button"
                disabled={resolvingCoordinates}
                style={({ pressed }) => [
                  styles.result,
                  styles.coordinateResult,
                  pressed && styles.resultPressed,
                ]}
                onPress={() => void selectTypedCoordinates()}
              >
                <View style={styles.coordinateResultCopy}>
                  <Text style={styles.resultName}>
                    Use {typedCoordinates.latitude.toFixed(5)},{' '}
                    {typedCoordinates.longitude.toFixed(5)}
                  </Text>
                  <Text style={styles.resultAddress}>
                    {resolvingCoordinates
                      ? 'Looking up a place name…'
                      : 'Latitude, longitude'}
                  </Text>
                </View>
                {resolvingCoordinates ? (
                  <ActivityIndicator color={colors.teal} size="small" />
                ) : null}
              </Pressable>
            </View>
          ) : !geoapifyConfigured && query.trim().length > 0 ? (
            <Text style={styles.coordinateHint}>
              Enter latitude and longitude, for example 13.0382, 80.1565, or
              paste a map link.
            </Text>
          ) : null}

          {suggestions.length > 0 ? (
            <View style={styles.results}>
              {suggestions.map((suggestion) => (
                <Pressable
                  key={suggestion.placeId}
                  style={({ pressed }) => [
                    styles.result,
                    pressed && styles.resultPressed,
                  ]}
                  onPress={() => selectSuggestion(suggestion)}
                >
                  <Text style={styles.resultName}>{suggestion.primaryText}</Text>
                  {suggestion.secondaryText ? (
                    <Text style={styles.resultAddress} numberOfLines={1}>
                      {suggestion.secondaryText}
                    </Text>
                  ) : null}
                </Pressable>
              ))}
            </View>
          ) : null}

          {!geoapifyConfigured ? (
            <View style={styles.placesUnavailable}>
              <Text style={styles.placesUnavailableTitle}>
                Free place search is not configured
              </Text>
              <Text style={styles.placesUnavailableBody}>
                Add a free Geoapify key, type latitude and longitude, use your
                current location, or choose a destination on the map. The map
                itself needs no key.
              </Text>
            </View>
          ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

          <Pressable
            accessibilityHint="Opens a full-screen map where you can tap or drag a destination pin"
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.mapPickerAction,
              pressed && styles.locationActionPressed,
            ]}
            onPress={onOpenMap}
          >
            <View style={styles.mapPickerIcon}>
              <Octicons color={colors.black} name="location" size={24} />
            </View>
            <View style={styles.mapPickerCopy}>
              <Text style={styles.mapPickerTitle}>Choose on map</Text>
              <Text style={styles.mapPickerBody}>
                Tap a location and preview the alarm radius
              </Text>
            </View>
            <Text style={styles.mapPickerArrow}>→</Text>
          </Pressable>

          <View style={styles.locationActions}>
            <Pressable
              accessibilityRole="button"
              disabled={locating}
              style={({ pressed }) => [
                styles.locationAction,
                pressed && styles.locationActionPressed,
                locating && styles.locationActionDisabled,
              ]}
              onPress={() => void useCurrentLocation()}
            >
              {locating ? (
                <ActivityIndicator color={colors.tealDark} size="small" />
              ) : (
                <Octicons
                  color={colors.tealDark}
                  name="location"
                  size={24}
                  style={styles.locationActionIcon}
                />
              )}
              <Text style={styles.locationActionText}>
                {locating ? 'Finding location…' : 'Use current location'}
              </Text>
            </Pressable>

          </View>
    </View>
  );
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
  inputShell: {
    minHeight: 58,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchIcon: {
    fontSize: 28,
    color: colors.orange,
    marginRight: 10,
    marginTop: -4,
  },
  input: {
    flex: 1,
    color: colors.ink,
    fontSize: 16,
    paddingVertical: 15,
  },
  results: {
    marginTop: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  result: {
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  resultPressed: {
    backgroundColor: colors.tealSoft,
  },
  resultName: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '700',
  },
  resultAddress: {
    color: colors.muted,
    fontSize: 13,
    marginTop: 3,
  },
  placesUnavailable: {
    borderLeftWidth: 3,
    borderLeftColor: colors.orange,
    paddingLeft: 11,
    paddingRight: 6,
    marginTop: 10,
  },
  placesUnavailableTitle: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '800',
  },
  placesUnavailableBody: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 3,
  },
  selectedCard: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.tealSoft,
    padding: 14,
  },
  pin: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.teal,
  },
  selectedCopy: {
    flex: 1,
    paddingHorizontal: 12,
  },
  selectedName: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: '800',
  },
  selectedAddress: {
    color: colors.muted,
    fontSize: 13,
    marginTop: 3,
  },
  selectedCoordinates: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: 7,
  },
  coordinateValue: {
    borderRadius: 7,
    backgroundColor: 'rgba(255,255,255,0.72)',
    color: colors.tealDark,
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  changeText: {
    color: colors.tealDark,
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 7,
  },
  selectedActions: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedMapButton: {
    minWidth: 54,
    minHeight: 34,
    borderRadius: 11,
    backgroundColor: colors.orange,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 9,
  },
  selectedMapButtonText: {
    color: colors.black,
    fontSize: 11,
    fontWeight: '900',
  },
  locationActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  mapPickerAction: {
    minHeight: 68,
    borderRadius: 17,
    backgroundColor: colors.teal,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    marginTop: 10,
  },
  mapPickerIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: colors.orange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapPickerCopy: {
    flex: 1,
    paddingHorizontal: 11,
  },
  mapPickerTitle: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '900',
  },
  mapPickerBody: {
    color: colors.white,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 2,
    opacity: 0.72,
  },
  mapPickerArrow: {
    color: colors.orange,
    fontSize: 22,
    fontWeight: '900',
  },
  locationAction: {
    flex: 1,
    minHeight: 58,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  locationActionPressed: {
    opacity: 0.75,
    transform: [{ scale: 0.99 }],
  },
  locationActionDisabled: {
    opacity: 0.58,
  },
  locationActionIcon: {
    marginRight: 6,
  },
  locationActionText: {
    flexShrink: 1,
    color: colors.tealDark,
    fontSize: 12,
    fontWeight: '800',
    lineHeight: 16,
    textAlign: 'center',
  },
  coordinateResult: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  coordinateResultCopy: {
    flex: 1,
  },
  coordinateHint: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 8,
  },
  error: {
    color: colors.danger,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 8,
  },
  });
}
