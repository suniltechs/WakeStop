import { NativeModules, Platform, TurboModuleRegistry } from 'react-native';

// react-native-android-widget throws on import when its native module is
// missing (iOS, or an Android build made before the widget was added), so
// every use of it is loaded lazily behind this check.
export const widgetModuleAvailable =
  Platform.OS === 'android' &&
  (TurboModuleRegistry.get('AndroidWidget') != null ||
    NativeModules.AndroidWidget != null);
