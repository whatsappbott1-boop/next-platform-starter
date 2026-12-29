export const SOUNDS = ['tap', 'paper', 'stamp', 'correct', 'wrong', 'coin', 'chime', 'finish'] as const;
export type SoundId = (typeof SOUNDS)[number];

/** Sound effects and one piece of background music. Never throws: a silent phone is not an error. */
export interface AudioService {
  play(sound: SoundId): void;
  /** Starts or pauses the music. Calling it twice with the same value does nothing. */
  setMusic(playing: boolean): void;
}
