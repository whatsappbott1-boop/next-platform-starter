import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export type Buzz = 'tap' | 'success' | 'error';

/** Fire and forget: a phone without a vibration motor is not an error. */
export function buzz(kind: Buzz): void {
  if (Platform.OS === 'web') return;
  const work =
    kind === 'tap'
      ? Haptics.selectionAsync()
      : Haptics.notificationAsync(
          kind === 'success' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error,
        );
  work.catch(() => {});
}
