import type { ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';

import { useGame } from '@/state/GameProvider';

import { AdCurtain } from './AdCurtain';
import { Text } from './Text';
import { colors } from './theme';

interface DialogProps {
  readonly title: string;
  readonly text?: string;
  /** Also called by the Android back button. */
  readonly onClose: () => void;
  readonly children: ReactNode;
  readonly testID?: string;
}

export function Dialog({ title, text, onClose, children, testID }: DialogProps) {
  const busy = useGame((state) => state.adBusy);
  return (
    <Modal
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={busy ? undefined : onClose}
    >
      <View style={styles.shade}>
        <View style={styles.box} testID={testID} accessibilityViewIsModal>
          <ScrollView contentContainerStyle={styles.content}>
            <Text variant="title" center>
              {title}
            </Text>
            {text !== undefined && <Text center>{text}</Text>}
            {children}
          </ScrollView>
        </View>
      </View>
      {/* A dialog covers the curtain of the page below, so it brings its own. */}
      <AdCurtain />
    </Modal>
  );
}

const styles = StyleSheet.create({
  shade: { flex: 1, backgroundColor: 'rgba(34, 28, 82, 0.6)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  box: { backgroundColor: colors.paper, borderRadius: 26, width: '100%', maxWidth: 400, maxHeight: '92%', flexShrink: 1 },
  content: { padding: 20, gap: 12 },
});
