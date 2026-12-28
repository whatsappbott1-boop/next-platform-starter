import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { createDeviceStore, GameProvider } from '@/state/GameProvider';
import { AdCurtain } from '@/ui/AdCurtain';
import { colors } from '@/ui/theme';

void SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [store] = useState(createDeviceStore);
  const ready = useSyncExternalStore(store.subscribe, () => store.getState().ready);

  useEffect(() => {
    void store.load();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') void store.flush();
    });
    return () => subscription.remove();
  }, [store]);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) return null;
  return (
    <SafeAreaProvider>
      <GameProvider store={store}>
        <View style={styles.page}>
          <Stack screenOptions={{ headerShown: false, animation: 'fade', contentStyle: styles.page }}>
            <Stack.Screen name="desk" options={{ gestureEnabled: false }} />
            <Stack.Screen name="result" options={{ gestureEnabled: false }} />
          </Stack>
          <AdCurtain />
        </View>
        <StatusBar style="dark" />
      </GameProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({ page: { flex: 1, backgroundColor: colors.skyTop } });
