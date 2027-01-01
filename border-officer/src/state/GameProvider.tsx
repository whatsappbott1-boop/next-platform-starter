import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react';

import { airportOf } from '@/content/airports';
import type { ContentPack } from '@/engine';
import { createTranslator, deviceLanguage, type Translator } from '@/i18n';
import { createAds } from '@/services/ads/createAds';
import { createDeviceAudio, VOICES, type SoundId } from '@/services/audio';
import { todayOn } from '@/services/calendar';
import { buzz, type Buzz } from '@/services/haptics';
import { createPurchases } from '@/services/purchases';

import { createGameStore, type GameState, type GameStore } from './gameStore';

const GameContext = createContext<GameStore | null>(null);
/** The airport that the current part of the screen is about. `null` means: where the player works. */
const AirportContext = createContext<string | null>(null);

/** The one place where the game meets the real device. */
export function createDeviceStore(): GameStore {
  return createGameStore({
    storage: AsyncStorage,
    ads: createAds(),
    purchases: createPurchases(AsyncStorage),
    audio: createDeviceAudio(),
    entropy: () => Date.now() + Math.random(),
    today: () => todayOn(new Date()),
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

/** Shows its children with the rules, things and words of a certain airport. */
export function AtAirport({ id, children }: { readonly id: string; readonly children: ReactNode }) {
  return <AirportContext value={id}>{children}</AirportContext>;
}

/** Shows its children at the airport of the running shift. The daily one may be somewhere else. */
export function AtShift({ children }: { readonly children: ReactNode }) {
  const id = useGame((state) => state.shift?.packId ?? state.airport);
  return <AtAirport id={id}>{children}</AtAirport>;
}

/** The content for this part of the screen. */
export function usePack(): ContentPack {
  const here = useGame((state) => state.airport);
  return airportOf(useContext(AirportContext) ?? here);
}

export function useTranslator(): Translator {
  const chosen = useGame((state) => state.settings.language);
  const { id } = usePack();
  return useMemo(() => createTranslator(chosen ?? deviceLanguage(), id), [chosen, id]);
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

/** Lets somebody say something in the language of this world, which has sounds but no words. */
export function useVoice(): (seed: number, words: string) => void {
  const { audio } = useStore();
  const voices = useGame((state) => state.settings.voices);
  return useCallback(
    (seed, words) => {
      const [short, long] = VOICES[(seed >>> 7) % VOICES.length] ?? VOICES[0];
      if (voices) audio.play(words.length > 34 ? long : short);
    },
    [audio, voices],
  );
}
