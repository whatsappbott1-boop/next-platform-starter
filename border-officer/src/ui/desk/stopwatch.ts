/** Counts only the time the player can actually use. */
export interface Stopwatch {
  start(): void;
  stop(): void;
  read(): number;
}

export function createStopwatch(now: () => number = () => performance.now()): Stopwatch {
  let total = 0;
  let since: number | null = null;
  return {
    start: () => {
      since ??= now();
    },
    stop: () => {
      if (since !== null) total += now() - since;
      since = null;
    },
    read: () => total + (since === null ? 0 : now() - since),
  };
}
