import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { createStopwatch, type Stopwatch } from './stopwatch';

/** Runs while `running` is true and the app is in the foreground. */
export function useStopwatch(running: boolean): Stopwatch {
  const [stopwatch] = useState(() => createStopwatch());

  useEffect(() => {
    if (!running) return;
    if (AppState.currentState !== 'background') stopwatch.start();
    const subscriptions = [
      AppState.addEventListener('change', (state) => {
        if (state === 'active') stopwatch.start();
        else stopwatch.stop();
      }),
    ];
    // Android also reports when something covers the game: the notification shade or a consent form.
    if (Platform.OS === 'android') {
      subscriptions.push(
        AppState.addEventListener('blur', () => stopwatch.stop()),
        AppState.addEventListener('focus', () => stopwatch.start()),
      );
    }
    return () => {
      for (const subscription of subscriptions) subscription.remove();
      stopwatch.stop();
    };
  }, [running, stopwatch]);

  return stopwatch;
}
