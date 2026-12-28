import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { createStopwatch, type Stopwatch } from './stopwatch';

/** Runs while `running` is true and the app is in the foreground. */
export function useStopwatch(running: boolean): Stopwatch {
  const [stopwatch] = useState(() => createStopwatch());

  useEffect(() => {
    if (!running) return;
    if (AppState.currentState !== 'background') stopwatch.start();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') stopwatch.start();
      else stopwatch.stop();
    });
    return () => {
      subscription.remove();
      stopwatch.stop();
    };
  }, [running, stopwatch]);

  return stopwatch;
}
