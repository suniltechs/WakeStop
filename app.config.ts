import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'WakeStop',
  slug: 'wake-stop',
  version: '1.0.0',
  scheme: 'wakestop',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  ios: {
    supportsTablet: false,
    bundleIdentifier: 'in.rentla.wakestop',
    infoPlist: {
      UIBackgroundModes: ['location', 'audio'],
    },
  },
  android: {
    package: 'in.rentla.wakestop',
    adaptiveIcon: {
      backgroundColor: '#FFFFFF',
      foregroundImage: './assets/android-icon-foreground.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    permissions: ['VIBRATE', 'WAKE_LOCK'],
  },
  plugins: [
    [
      'expo-dev-client',
      {
        toolsButton: false,
      },
    ],
    '@maplibre/maplibre-react-native',
    '@react-native-vector-icons/ant-design',
    '@react-native-vector-icons/material-design-icons',
    '@react-native-vector-icons/material-icons',
    '@react-native-vector-icons/octicons',
    '@react-native-vector-icons/simple-line-icons',
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'WakeStop uses your location to show the distance to your stop.',
        locationAlwaysAndWhenInUsePermission:
          'WakeStop needs background location to wake you before your stop when the screen is locked.',
        isIosBackgroundLocationEnabled: true,
        isAndroidBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
        androidForegroundServiceIcon: './assets/android-icon-monochrome.png',
      },
    ],
    [
      'expo-notifications',
      {
        color: '#FCA311',
        defaultChannel: 'arrival-alarm-v2',
        sounds: ['./assets/near_to_the_stop.wav'],
      },
    ],
    // Android launcher shortcuts (long-press the app icon).
    'expo-quick-actions',
    [
      'react-native-android-widget',
      {
        widgets: [
          {
            name: 'Commute',
            label: 'WakeStop commute',
            description: 'Start your AM or PM trip in one tap.',
            // The plugin has no minResize* options, so these are also the
            // smallest sizes the user can shrink the widget to.
            minWidth: '180dp',
            minHeight: '110dp',
            // Default size on Android 12+; no max so any launcher grid works.
            targetCellWidth: 4,
            targetCellHeight: 2,
            resizeMode: 'horizontal|vertical',
            // Redraw every 30 minutes (the Android minimum) so the
            // highlighted AM/PM leg follows the time of day.
            updatePeriodMillis: 1_800_000,
          },
        ],
      },
    ],
    [
      'expo-audio',
      {
        enableBackgroundPlayback: true,
        enableBackgroundRecording: false,
        recordAudioAndroid: false,
        microphonePermission: false,
      },
    ],
  ],
  web: {
    favicon: './assets/favicon.png',
  },
  extra: {
    eas: {
      projectId: '43a354a2-0fa8-49ee-8f64-f25c3f555e32',
    },
  },
});
