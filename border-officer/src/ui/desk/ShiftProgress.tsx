import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { streakOf, type ShiftState } from '@/engine';
import { usePack, useTranslator } from '@/state/GameProvider';

import { Glyph } from '../art/Glyph';
import { iconShapes } from '../art/iconShapes';
import { Text } from '../Text';
import { colors } from '../theme';

/** One dot per traveler: full and green for a good call, a red cross for a bad one. */
export function ShiftProgress({ shift }: { readonly shift: ShiftState }) {
  const { t } = useTranslator();
  const pack = usePack();
  const tight = useWindowDimensions().width < 360;
  const label = t('desk.progress', { n: shift.index + 1, total: shift.cases.length });
  const streak = streakOf(shift);
  const onARoll = shift.mode === 'career' && streak >= pack.economy.streak.from;
  return (
    <View accessible accessibilityLabel={onARoll ? `${label}. ${t('result.streak.count', { n: streak })}` : label} style={styles.progress} testID="progress">
      <Text variant="small" numberOfLines={1}>
        {label}
      </Text>
      <View style={[styles.dots, tight && styles.tight]}>
        {shift.cases.map((person, index) => {
          const verdict = shift.verdicts[index];
          if (verdict?.correct === false) {
            return <Glyph key={person.id} shape={iconShapes.cross} size={9} color="#D93562" contrast="#FFFFFF" />;
          }
          return (
            <View
              key={person.id}
              style={[
                styles.dot,
                tight && styles.small,
                verdict && styles.right,
                index === shift.index && !verdict && styles.current,
              ]}
            />
          );
        })}
        {onARoll && (
          <View style={styles.streak} testID="desk-streak">
            <Glyph shape={iconShapes.star} size={11} color={colors.ink} contrast={colors.sun} />
            <Text variant="label">{streak}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  progress: { flex: 1, gap: 3 },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tight: { gap: 3 },
  small: { width: 6, height: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(34, 28, 82, 0.2)' },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: colors.sun, borderRadius: 999, paddingHorizontal: 6, marginLeft: 2, marginVertical: -4 },
  right: { backgroundColor: '#1FAF82' },
  current: { backgroundColor: colors.violet },
});
