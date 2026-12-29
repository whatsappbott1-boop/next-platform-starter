import { StyleSheet, View } from 'react-native';

import { useTranslator } from '@/state/GameProvider';

import { Glyph } from './art/Glyph';
import { iconShapes } from './art/iconShapes';
import { colors } from './theme';

/** One stamp per traveler. Shape and color say the same, so either is enough. */
export function Marks({ marks }: { readonly marks: readonly boolean[] }) {
  const { t } = useTranslator();
  const right = marks.filter(Boolean).length;
  return (
    <View style={styles.row} accessible accessibilityLabel={t('daily.marks.a11y', { n: right, wrong: marks.length - right })} testID="marks">
      {marks.map((good, index) => (
        <View key={index} style={[styles.mark, { backgroundColor: good ? colors.goodTint : colors.badTint }]}>
          <Glyph shape={iconShapes[good ? 'check' : 'cross']} size={18} color={good ? colors.good : colors.bad} contrast="#FFFFFF" />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 5 },
  mark: { width: 29, height: 29, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
});
