import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useWide } from './useWide';

/** Two columns on a tablet, one below the other on a phone. */
export function Columns({ left, right }: { readonly left: ReactNode; readonly right: ReactNode }) {
  const wide = useWide();
  if (!wide) {
    return (
      <>
        {left}
        {right}
      </>
    );
  }
  return (
    <View style={styles.row}>
      <View style={styles.column}>{left}</View>
      <View style={styles.column}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 18 },
  column: { flex: 1, gap: 14 },
});
