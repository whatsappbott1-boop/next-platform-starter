/** Four people who speak no language at all, each with something short and something long to say. */
export const VOICES = [
  ['voice1short', 'voice1long'],
  ['voice2short', 'voice2long'],
  ['voice3short', 'voice3long'],
  ['voice4short', 'voice4long'],
] as const;
export const SOUNDS = ['tap', 'paper', 'stamp', 'correct', 'wrong', 'coin', 'chime', 'finish', ...VOICES.flat()] as const;
export type SoundId = (typeof SOUNDS)[number];

/** Sound effects and one piece of background music. Never throws: a silent phone is not an error. */
export interface AudioService {
  play(sound: SoundId): void;
  /** Starts or pauses the music. Calling it twice with the same value does nothing. */
  setMusic(playing: boolean): void;
}
