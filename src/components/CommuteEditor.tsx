import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { AppColors } from '../theme';
import { useAppTheme } from '../themeContext';
import type {
  CommuteLeg,
  Coordinates,
  Destination,
  SavedRoute,
} from '../types';
import {
  buildCommuteRoute,
  defaultCommuteLabel,
  getCommuteLegs,
  legEndpointsAreDistinct,
} from '../utils/commute';
import { formatDistance } from '../utils/distance';
import { createId } from '../utils/id';
import { alarmRearmDistanceMeters } from '../utils/tripStatus';
import { DestinationMapPicker } from './DestinationMapPicker';
import { DestinationSearch } from './DestinationSearch';
import { RadiusSelector } from './RadiusSelector';

type Field = 'amFrom' | 'amTo' | 'pmFrom' | 'pmTo';

type Props = {
  visible: boolean;
  // The commute to edit, or null to create a new one.
  route: SavedRoute | null;
  currentLocation?: Coordinates;
  defaultRadiusMeters: number;
  onCancel: () => void;
  onSave: (route: SavedRoute) => void;
};

export function CommuteEditor({
  visible,
  route,
  currentLocation,
  defaultRadiusMeters,
  onCancel,
  onSave,
}: Props) {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [label, setLabel] = useState('');
  const [places, setPlaces] = useState<Record<Field, Destination | null>>({
    amFrom: null,
    amTo: null,
    pmFrom: null,
    pmTo: null,
  });
  const [pmIsReverse, setPmIsReverse] = useState(true);
  const [radiusMeters, setRadiusMeters] = useState(defaultRadiusMeters);
  const [favorite, setFavorite] = useState(false);
  const [mapField, setMapField] = useState<Field | null>(null);

  // Load the commute each time the editor opens.
  useEffect(() => {
    if (!visible) return;

    const legs = route ? getCommuteLegs(route) : null;
    setLabel(route && legs && route.label !== defaultCommuteLabel(legs.am) ? route.label : '');
    setPlaces({
      amFrom: legs?.am.from ?? null,
      amTo: legs?.am.to ?? null,
      pmFrom: legs?.pm.from ?? null,
      pmTo: legs?.pm.to ?? null,
    });
    setPmIsReverse(legs?.pmIsReverse ?? true);
    setRadiusMeters(route?.radiusMeters ?? defaultRadiusMeters);
    setFavorite(route?.favorite ?? false);
    setMapField(null);
  }, [defaultRadiusMeters, route, visible]);

  const setPlace = (field: Field, place: Destination | null) =>
    setPlaces((current) => ({ ...current, [field]: place }));

  const handleReverseChange = (reverse: boolean) => {
    setPmIsReverse(reverse);
    // Start a custom PM leg from the reverse of AM so only changes are needed.
    if (!reverse) {
      setPlaces((current) => ({
        ...current,
        pmFrom: current.pmFrom ?? current.amTo,
        pmTo: current.pmTo ?? current.amFrom,
      }));
    }
  };

  const handleSave = () => {
    const { amFrom, amTo, pmFrom, pmTo } = places;
    if (!amFrom || !amTo) {
      Alert.alert('Complete the AM trip', 'Choose where your morning trip starts and ends.');
      return;
    }
    const am: CommuteLeg = { from: amFrom, to: amTo };
    let pm: CommuteLeg = { from: amTo, to: amFrom };
    if (!pmIsReverse) {
      if (!pmFrom || !pmTo) {
        Alert.alert('Complete the PM trip', 'Choose where your evening trip starts and ends.');
        return;
      }
      pm = { from: pmFrom, to: pmTo };
    }

    const tooClose = [am, pm].find(
      (leg) => !legEndpointsAreDistinct(leg, radiusMeters),
    );
    if (tooClose) {
      Alert.alert(
        'Stops are too close',
        `${tooClose.from.name} and ${tooClose.to.name} must be more than ${formatDistance(
          alarmRearmDistanceMeters(radiusMeters),
        )} apart for the alarm to work.`,
      );
      return;
    }

    onSave(
      buildCommuteRoute({
        id: route?.id ?? createId('route'),
        label,
        legs: { am, pm, pmIsReverse },
        radiusMeters,
        favorite,
        createdAt: route?.createdAt ?? Date.now(),
      }),
    );
  };

  const placeField = (field: Field, title: string, placeholder: string) => (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{title}</Text>
      <DestinationSearch
        origin={currentLocation}
        placeholder={placeholder}
        value={places[field]}
        onChange={(place) => setPlace(field, place)}
        onOpenMap={() => setMapField(field)}
      />
    </View>
  );

  return (
    <Modal
      animationType="slide"
      onRequestClose={onCancel}
      presentationStyle="fullScreen"
      visible={visible}
    >
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>COMMUTE</Text>
            <Text style={styles.title}>
              {route ? 'Edit commute' : 'New commute'}
            </Text>
          </View>
          <Pressable
            accessibilityLabel="Close without saving"
            accessibilityRole="button"
            hitSlop={10}
            style={({ pressed }) => [
              styles.closeButton,
              pressed && styles.pressed,
            ]}
            onPress={onCancel}
          >
            <Text style={styles.closeText}>×</Text>
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.sectionTitle}>Name</Text>
          <TextInput
            accessibilityLabel="Commute name"
            placeholder={
              places.amFrom && places.amTo
                ? defaultCommuteLabel({ from: places.amFrom, to: places.amTo })
                : 'Optional, e.g. College commute'
            }
            placeholderTextColor={colors.muted}
            style={styles.nameInput}
            value={label}
            onChangeText={setLabel}
          />

          <View style={styles.legHeader}>
            <Text style={styles.periodBadge}>AM</Text>
            <Text style={styles.sectionTitle}>Morning trip</Text>
          </View>
          {placeField('amFrom', 'From', 'Search where you board')}
          {placeField('amTo', 'To', 'Search where you get off')}

          <View style={styles.legHeader}>
            <Text style={styles.periodBadge}>PM</Text>
            <Text style={styles.sectionTitle}>Evening trip</Text>
          </View>
          <View style={styles.switchRow}>
            <View style={styles.switchCopy}>
              <Text style={styles.switchTitle}>Evening trip is the reverse</Text>
              <Text style={styles.switchBody}>
                Turn off to get on or off at different stops in the evening.
              </Text>
            </View>
            <Switch
              accessibilityLabel="Evening trip is the reverse of the morning trip"
              thumbColor={pmIsReverse ? colors.orange : colors.surface}
              trackColor={{ false: colors.gray, true: colors.ink }}
              value={pmIsReverse}
              onValueChange={handleReverseChange}
            />
          </View>
          {pmIsReverse ? (
            <View style={styles.reverseCard}>
              <Text style={styles.reverseText}>
                {places.amFrom && places.amTo
                  ? `${places.amTo.name} → ${places.amFrom.name}`
                  : 'Fills in from the morning trip'}
              </Text>
            </View>
          ) : (
            <>
              {placeField('pmFrom', 'From', 'Search where you board')}
              {placeField('pmTo', 'To', 'Search where you get off')}
            </>
          )}

          <Text style={[styles.sectionTitle, styles.sectionGap]}>
            Alarm distance
          </Text>
          <RadiusSelector value={radiusMeters} onChange={setRadiusMeters} />

          <View style={[styles.switchRow, styles.sectionGap]}>
            <View style={styles.switchCopy}>
              <Text style={styles.switchTitle}>Show on widget and shortcuts</Text>
              <Text style={styles.switchBody}>
                The home-screen widget and app-icon shortcuts start this
                commute first.
              </Text>
            </View>
            <Switch
              accessibilityLabel="Show on widget and shortcuts"
              thumbColor={favorite ? colors.orange : colors.surface}
              trackColor={{ false: colors.gray, true: colors.ink }}
              value={favorite}
              onValueChange={setFavorite}
            />
          </View>

          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.saveButton,
              pressed && styles.pressed,
            ]}
            onPress={handleSave}
          >
            <Text style={styles.saveButtonText}>Save commute</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>

      <DestinationMapPicker
        destination={mapField ? places[mapField] : null}
        origin={currentLocation}
        radiusMeters={radiusMeters}
        visible={mapField !== null}
        onCancel={() => setMapField(null)}
        onConfirm={(place, selectedRadius) => {
          if (mapField) setPlace(mapField, place);
          setRadiusMeters(selectedRadius);
          setMapField(null);
        }}
      />
    </Modal>
  );
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      minHeight: 86,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 20,
    },
    eyebrow: {
      color: colors.orange,
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 1.7,
    },
    title: {
      color: colors.ink,
      fontSize: 27,
      fontWeight: '900',
      marginTop: 2,
    },
    closeButton: {
      width: 44,
      height: 44,
      borderRadius: 15,
      backgroundColor: colors.gray,
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: 'auto',
    },
    closeText: {
      color: colors.ink,
      fontSize: 30,
      lineHeight: 32,
      fontWeight: '500',
    },
    content: {
      paddingHorizontal: 20,
      paddingTop: 24,
      paddingBottom: 40,
    },
    sectionTitle: {
      color: colors.ink,
      fontSize: 17,
      fontWeight: '900',
    },
    sectionGap: {
      marginTop: 28,
      marginBottom: 12,
    },
    nameInput: {
      minHeight: 52,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      color: colors.ink,
      fontSize: 15,
      paddingHorizontal: 16,
      marginTop: 10,
    },
    legHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 28,
      marginBottom: 12,
    },
    periodBadge: {
      overflow: 'hidden',
      borderRadius: 8,
      backgroundColor: colors.orange,
      color: colors.black,
      fontSize: 12,
      fontWeight: '900',
      paddingHorizontal: 8,
      paddingVertical: 4,
      marginRight: 9,
    },
    field: {
      marginBottom: 14,
    },
    fieldLabel: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 0.6,
      marginBottom: 7,
      textTransform: 'uppercase',
    },
    switchRow: {
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      flexDirection: 'row',
      alignItems: 'center',
      padding: 14,
      marginBottom: 12,
    },
    switchCopy: {
      flex: 1,
      paddingRight: 12,
    },
    switchTitle: {
      color: colors.ink,
      fontSize: 14,
      fontWeight: '800',
    },
    switchBody: {
      color: colors.muted,
      fontSize: 12,
      lineHeight: 17,
      marginTop: 3,
    },
    reverseCard: {
      borderRadius: 16,
      backgroundColor: colors.gray,
      paddingHorizontal: 16,
      paddingVertical: 14,
    },
    reverseText: {
      color: colors.ink,
      fontSize: 14,
      fontWeight: '700',
    },
    saveButton: {
      minHeight: 58,
      borderRadius: 18,
      backgroundColor: colors.orange,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 30,
    },
    saveButtonText: {
      color: colors.black,
      fontSize: 16,
      fontWeight: '900',
    },
    pressed: {
      opacity: 0.8,
      transform: [{ scale: 0.99 }],
    },
  });
}
