import { StyleSheet, View } from 'react-native';

import { useTranslator } from '@/state/GameProvider';

import { iconShapes } from './art/iconShapes';
import { Glyph } from './art/Glyph';
import { Text } from './Text';
import { colors } from './theme';

export function Money({ amount }: { readonly amount: number }) {
  const { t, number } = useTranslator();
  return (
    <View style={styles.pill} accessible accessibilityLabel={t('status.money', { n: number(amount) })}>
      <Glyph shape={iconShapes.coin} size={18} color="#E0A21B" contrast="#FFE9AE" />
      <Text variant="strong" testID="money">
        {number(amount)}
      </Text>
    </View>
  );
}

export function Reputation({ value, max, compact = false }: { readonly value: number; readonly max: number; readonly compact?: boolean }) {
  const { t } = useTranslator();
  const share = value / max;
  const color = share > 0.5 ? '#1FAF82' : share > 0.25 ? '#E59A1C' : '#D93562';
  return (
    <View style={styles.pill} accessible accessibilityLabel={t('status.reputation.a11y', { n: Math.round(share * 100) })}>
      <Glyph shape={iconShapes.shield} size={18} color={color} contrast="#FFFFFF" />
      {!compact && (
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${share * 100}%`, backgroundColor: color }]} />
        </View>
      )}
      <Text variant="strong" testID="reputation">
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderRadius: 999,
    paddingHorizontal: 10,
    height: 34,
  },
  track: { width: 44, height: 8, borderRadius: 4, backgroundColor: colors.line, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
});
