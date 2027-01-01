import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors } from './theme';

interface SpeechBubbleProps {
  /** Where the speaker stands. */
  readonly from?: 'left' | 'below';
  readonly testID?: string;
  readonly children: ReactNode;
}

/** What somebody says out loud. Screen readers read it out whenever it changes. */
export function SpeechBubble({ from = 'left', testID, children }: SpeechBubbleProps) {
  return (
    <View style={styles.bubble} accessibilityLiveRegion="polite" testID={testID}>
      <View style={[styles.tail, from === 'below' && styles.below]} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: { backgroundColor: colors.paper, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 9 },
  tail: {
    position: 'absolute',
    left: -5,
    bottom: 14,
    width: 14,
    height: 14,
    backgroundColor: colors.paper,
    transform: [{ rotate: '45deg' }],
    borderRadius: 3,
  },
  below: { left: '50%', bottom: -6 },
});
