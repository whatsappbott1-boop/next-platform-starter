import { useEffect } from 'react';
import { ActivityIndicator, BackHandler, StyleSheet, View } from 'react-native';

import { useGame, useTranslator } from '@/state/GameProvider';

import { Text } from './Text';

/** Covers the game while an ad loads or runs. The ad service guarantees that this ends. */
export function AdCurtain() {
  const busy = useGame((state) => state.adBusy);
  const { t } = useTranslator();

  useEffect(() => {
    if (!busy) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => subscription.remove();
  }, [busy]);

  if (!busy) return null;
  return (
    <View style={styles.curtain} testID="ad-curtain">
      <ActivityIndicator size="large" color="#FFFFFF" />
      <Text variant="heading" color="#FFFFFF" center>
        {t('offer.loading')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  curtain: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(34, 28, 82, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: 24,
  },
});
