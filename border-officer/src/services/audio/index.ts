import { createAudioPlayer, setAudioModeAsync, type AudioSource } from 'expo-audio';

import { createAudio } from './createAudio';
import type { AudioService, SoundId } from './types';

export { VOICES, type AudioService, type SoundId } from './types';

const files: Record<SoundId, AudioSource> = {
  tap: require('../../../assets/audio/tap.wav'),
  paper: require('../../../assets/audio/paper.wav'),
  stamp: require('../../../assets/audio/stamp.wav'),
  correct: require('../../../assets/audio/correct.wav'),
  wrong: require('../../../assets/audio/wrong.wav'),
  coin: require('../../../assets/audio/coin.wav'),
  chime: require('../../../assets/audio/chime.wav'),
  finish: require('../../../assets/audio/finish.wav'),
  voice1short: require('../../../assets/audio/voice1short.wav'),
  voice1long: require('../../../assets/audio/voice1long.wav'),
  voice2short: require('../../../assets/audio/voice2short.wav'),
  voice2long: require('../../../assets/audio/voice2long.wav'),
  voice3short: require('../../../assets/audio/voice3short.wav'),
  voice3long: require('../../../assets/audio/voice3long.wav'),
  voice4short: require('../../../assets/audio/voice4short.wav'),
  voice4long: require('../../../assets/audio/voice4long.wav'),
};
const lounge: AudioSource = require('../../../assets/audio/lounge.m4a');

/**
 * Every player reports its position twice a second, also when it is silent, and wakes the phone up for it.
 * Nobody here listens. Once an hour is as good as never.
 */
const QUIET = { updateInterval: 3_600_000 };

export function createDeviceAudio(): AudioService {
  return createAudio({
    setUp: () =>
      setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false }),
    createEffect: (sound) => createAudioPlayer(files[sound], QUIET),
    createMusic: () => createAudioPlayer(lounge, QUIET),
  });
}
