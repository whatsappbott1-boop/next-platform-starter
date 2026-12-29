import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Backdrop } from './art/Backdrop';
import { useWide } from './useWide';

interface ScreenProps {
  readonly children: ReactNode;
  /** Stays visible below the scrolling part. */
  readonly footer?: ReactNode;
  readonly header?: ReactNode;
  /** `false` for screens that manage their own space. */
  readonly scroll?: boolean;
  readonly testID?: string;
}

/** Full-screen page: background, safe areas and a content area that never gets too wide to read. */
export function Screen({ children, footer, header, scroll = true, testID }: ScreenProps) {
  const wide = useWide();
  return (
    <View style={styles.page} testID={testID}>
      <Backdrop />
      <SafeAreaView style={styles.safe}>
        <View style={[styles.column, wide && styles.wide]}>
          {header}
          {scroll ? (
            <ScrollView contentContainerStyle={[styles.content, wide && styles.wideContent]} showsVerticalScrollIndicator={false}>
              {children}
            </ScrollView>
          ) : (
            <View style={styles.fill}>{children}</View>
          )}
          {footer && <View style={[styles.footer, wide && styles.wideFooter]}>{footer}</View>}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  safe: { flex: 1, alignItems: 'center' },
  column: { flex: 1, width: '100%', maxWidth: 520 },
  wide: { maxWidth: 1000 },
  fill: { flex: 1 },
  content: { padding: 16, gap: 14, flexGrow: 1 },
  wideContent: { paddingVertical: 24, gap: 18 },
  wideFooter: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingBottom: 28 },
  footer: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 8 },
});
