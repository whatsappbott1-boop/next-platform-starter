import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Backdrop } from './art/Backdrop';

interface ScreenProps {
  readonly children: ReactNode;
  /** Stays visible below the scrolling part. */
  readonly footer?: ReactNode;
  readonly header?: ReactNode;
  /** `false` for screens that manage their own space. */
  readonly scroll?: boolean;
  readonly testID?: string;
}

/** Full-screen page: background, safe areas and one column that never gets too wide. */
export function Screen({ children, footer, header, scroll = true, testID }: ScreenProps) {
  return (
    <View style={styles.page} testID={testID}>
      <Backdrop />
      <SafeAreaView style={styles.safe}>
        <View style={styles.column}>
          {header}
          {scroll ? (
            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
              {children}
            </ScrollView>
          ) : (
            <View style={styles.fill}>{children}</View>
          )}
          {footer && <View style={styles.footer}>{footer}</View>}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  safe: { flex: 1, alignItems: 'center' },
  column: { flex: 1, width: '100%', maxWidth: 520 },
  fill: { flex: 1 },
  content: { padding: 16, gap: 14, flexGrow: 1 },
  footer: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 8 },
});
