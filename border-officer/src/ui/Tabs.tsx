import { Pressable, StyleSheet, View } from 'react-native';

import { useFeedback } from '@/state/GameProvider';

import { Text } from './Text';
import { colors, TOUCH } from './theme';

interface TabsProps<Id extends string> {
  readonly tabs: readonly { readonly id: Id; readonly label: string }[];
  readonly active: Id;
  readonly onSelect: (id: Id) => void;
}

/** Switches between the parts of one screen. */
export function Tabs<Id extends string>({ tabs, active, onSelect }: TabsProps<Id>) {
  const feedback = useFeedback();
  return (
    <View style={styles.row} accessibilityRole="tablist">
      {tabs.map(({ id, label }) => {
        const selected = id === active;
        return (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            aria-selected={selected}
            onPress={() => {
              feedback('paper');
              onSelect(id);
            }}
            style={[styles.tab, selected && styles.selected]}
            testID={`part-${id}`}
          >
            <Text variant="strong" color={selected ? '#FFFFFF' : colors.ink} center>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, width: '100%', maxWidth: 520, alignSelf: 'center' },
  tab: { flex: 1, minHeight: TOUCH, borderRadius: 14, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', padding: 8 },
  selected: { backgroundColor: colors.violet },
});
