import { registerRootComponent } from 'expo';

import './src/backgroundLocationTask';
import { widgetModuleAvailable } from './src/widget/widgetModule';
import App from './App';

// Renders the home-screen widget headlessly when Android asks for it.
if (widgetModuleAvailable) {
  const { registerWidgetTaskHandler } =
    require('react-native-android-widget') as typeof import('react-native-android-widget');
  const { widgetTaskHandler } =
    require('./src/widget/widgetTaskHandler') as typeof import('./src/widget/widgetTaskHandler');
  registerWidgetTaskHandler(widgetTaskHandler);
}

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
