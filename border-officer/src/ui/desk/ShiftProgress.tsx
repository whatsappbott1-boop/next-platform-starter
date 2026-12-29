import { StyleSheet, View } from 'react-native';

import type { ShiftState } from '@/engine';
import { useTranslator } from '@/state/GameProvider';

import { Glyph } from '../art/Glyph';
import { iconShapes } from '../art/iconShapes';
import { Text } from '../Text';
import { colors } from '../theme';

/** One dot per traveler: full and green for a good call, a red cross for a bad one. */
export function ShiftProgress({ shift }: { readonly shift: ShiftState }) {
  const { t } = useTranslator();
  const label = t('desk.progress', { n: shift.index + 1, total: shift.cases.length });
  return (
    <View accessible accessibilityLabel={label} style={styles.progress} testID="progress">
      <Text variant="small" numberOfLines={1}>
        {label}
      </Text>
      <View style={styles.dots}>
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
                verdict && styles.right,
                index === shift.index && !verdict && styles.current,
              ]}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  progress: { flex: 1, gap: 3 },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(34, 28, 82, 0.2)' },
  right: { backgroundColor: '#1FAF82' },
  current: { backgroundColor: colors.violet },
});
