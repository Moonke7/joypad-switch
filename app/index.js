import 'react-native-gesture-handler';
import { registerRootComponent } from 'expo';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StyleSheet } from 'react-native';

import App from './App';

function Root() {
  return <GestureHandlerRootView style={styles.root}><App /></GestureHandlerRootView>;
}

const styles = StyleSheet.create({ root: { flex: 1 } });

// registerRootComponent calls AppRegistry.registerComponent('main', () => Root);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(Root);
