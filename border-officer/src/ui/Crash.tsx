import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { createTranslator, deviceLanguage } from '@/i18n';
import { dropSavedShift } from '@/state/gameStore';

import { Button } from './Button';
import { Text } from './Text';
import { colors } from './theme';

/**
 * Shown instead of a white page when something breaks. It replaces the whole game, so it uses
 * nothing of it: no store, no saved language. Opening again reads the save from the phone.
 */
export function Crash({ error, retry }: ErrorBoundaryProps) {
  const { t } = createTranslator(deviceLanguage());
  const router = useRouter();

  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => {});
  }, []);

  const open = async () => {
    router.replace('/');
    await retry();
  };
  const restart = async () => {
    await dropSavedShift(AsyncStorage).catch(() => {});
    await open();
  };

  return (
    <View style={styles.page} testID="crash">
      <ScrollView contentContainerStyle={styles.content}>
        <Text variant="title" center accessibilityRole="header">
          {t('crash.title')}
        </Text>
        <Text center>{t('crash.text')}</Text>
        <Button label={t('crash.retry')} icon="retry" onPress={() => void open()} testID="crash-retry" />
        <Button tone="secondary" label={t('crash.restart')} onPress={() => void restart()} testID="crash-restart" />
        <Text variant="label" color={colors.inkSoft} center selectable>
          {error.message.slice(0, 300)}
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.skyTop, alignItems: 'center' },
  content: { flexGrow: 1, width: '100%', maxWidth: 420, justifyContent: 'center', padding: 24, gap: 14 },
});
