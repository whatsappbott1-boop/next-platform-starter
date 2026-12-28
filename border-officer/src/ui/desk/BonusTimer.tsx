import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useStore, useTranslator } from '@/state/GameProvider';

import { colors } from '../theme';
import type { Stopwatch } from './stopwatch';

/** Shrinking bar: how long a speed bonus is still possible. Running out costs nothing else. */
export function BonusTimer({ stopwatch }: { readonly stopwatch: Stopwatch }) {
  const { pack } = useStore();
  const { t } = useTranslator();
  const { zeroAtMs, fullUntilMs } = pack.economy.speed;
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setElapsed(stopwatch.read()), 250);
    return () => clearInterval(timer);
  }, [stopwatch]);

  const left = Math.max(0, zeroAtMs - elapsed);
  const seconds = Math.ceil(left / 1000);
  return (
    <View
      style={styles.track}
      accessible
      accessibilityRole="timer"
      accessibilityLabel={seconds > 0 ? t('desk.time.left', { n: seconds }) : t('desk.time.up')}
      testID="bonus-timer"
    >
      <View style={[styles.fill, { width: `${(left / zeroAtMs) * 100}%` }, elapsed > fullUntilMs && styles.fading]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 7, borderRadius: 4, backgroundColor: 'rgba(34, 28, 82, 0.18)', overflow: 'hidden', marginHorizontal: 12 },
  fill: { height: 7, borderRadius: 4, backgroundColor: '#1FAF82' },
  fading: { backgroundColor: colors.orange },
});
