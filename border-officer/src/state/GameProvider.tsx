import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react';

import { pack } from '@/content';
import { createTranslator, deviceLanguage, type Translator } from '@/i18n';
import { createAds } from '@/services/ads/createAds';
import { createDeviceAudio, type SoundId } from '@/services/audio';
import { buzz, type Buzz } from '@/services/haptics';
import { createPurchases } from '@/services/purchases';

import { createGameStore, type GameState, type GameStore } from './gameStore';

const GameContext = createContext<GameStore | null>(null);

/** The one place where the game meets the real device. */
export function createDeviceStore(): GameStore {
  return createGameStore(pack, {
    storage: AsyncStorage,
    ads: createAds(),
    purchases: createPurchases(AsyncStorage),
    audio: createDeviceAudio(),
    entropy: () => Date.now() + Math.random(),
  });
}

export function GameProvider({ store, children }: { readonly store: GameStore; readonly children: ReactNode }) {
  return <GameContext value={store}>{children}</GameContext>;
}

export function useStore(): GameStore {
  const store = useContext(GameContext);
  if (!store) throw new Error('GameProvider is missing');
  return store;
}

export function useGame<T>(select: (state: GameState) => T): T {
  const store = useStore();
  return useSyncExternalStore(store.subscribe, () => select(store.getState()));
}

export function useTranslator(): Translator {
  const chosen = useGame((state) => state.settings.language);
  return useMemo(() => createTranslator(chosen ?? deviceLanguage()), [chosen]);
}

const vibrations: Partial<Record<SoundId, Buzz>> = {
  tap: 'tap',
  paper: 'tap',
  stamp: 'tap',
  correct: 'success',
  wrong: 'error',
  coin: 'success',
};

/** Answers the player's finger with a sound and a vibration, as far as the settings allow. */
export function useFeedback(): (event: SoundId) => void {
  const { audio } = useStore();
  const sound = useGame((state) => state.settings.sound);
  const haptics = useGame((state) => state.settings.haptics);
  return useMemo(
    () => (event) => {
      const vibration = vibrations[event];
      if (haptics && vibration) buzz(vibration);
      if (sound) audio.play(event);
    },
    [audio, haptics, sound],
  );
}
