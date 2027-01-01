import { VOICES, type AudioService, type SoundId } from './types';

/** The parts of a sound player that the game needs. */
export interface Player {
  volume: number;
  loop: boolean;
  play(): void;
  pause(): void;
  seekTo(seconds: number): Promise<void>;
  /** Gives the memory back. The player cannot be used again. */
  remove(): void;
}

export interface AudioSdk {
  /** Plays next to other apps, obeys the mute switch and stops in the background. */
  setUp(): Promise<void>;
  createEffect(sound: SoundId): Player;
  createMusic(): Player;
}

const EFFECT_VOLUME = 0.6;
const MUSIC_VOLUME = 0.22;
/** Two people can talk to each other without loading anything again. More would only cost memory. */
const KEPT_VOICES = 4;
const voiceIds: readonly SoundId[] = VOICES.flat();

export function createAudio(sdk: AudioSdk): AudioService {
  const effects = new Map<SoundId, Player>();
  /** Most recent last. */
  let voices: readonly SoundId[] = [];
  let music: Player | null = null;
  let playing = false;
  let ready: Promise<void> | null = null;

  const start = () => {
    ready ??= Promise.resolve()
      .then(sdk.setUp)
      .catch(() => {});
    return ready;
  };

  return {
    play: (sound) => {
      void start()
        .then(async () => {
          if (voiceIds.includes(sound)) {
            // Nobody talks over somebody else.
            const before = voices.at(-1);
            if (before && before !== sound) effects.get(before)?.pause();
            voices = [...voices.filter((id) => id !== sound), sound];
            for (const id of voices.slice(0, -KEPT_VOICES)) {
              effects.get(id)?.remove();
              effects.delete(id);
            }
            voices = voices.slice(-KEPT_VOICES);
          }
          let player = effects.get(sound);
          if (player) {
            // The same effect again: from the beginning, even if it is still running.
            await player.seekTo(0);
          } else {
            player = sdk.createEffect(sound);
            player.volume = EFFECT_VOLUME;
            effects.set(sound, player);
          }
          player.play();
        })
        .catch(() => {});
    },
    setMusic: (wanted) => {
      if (playing === wanted) return;
      playing = wanted;
      void start()
        .then(() => {
          // The answer may have changed while the phone was getting ready.
          if (!playing) {
            music?.pause();
            return;
          }
          if (!music) {
            music = sdk.createMusic();
            music.loop = true;
            music.volume = MUSIC_VOLUME;
          }
          music.play();
        })
        .catch(() => {});
    },
  };
}
