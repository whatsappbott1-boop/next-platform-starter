import { createAudioPlayer, setAudioModeAsync, type AudioSource } from 'expo-audio';

import { createAudio } from './createAudio';
import type { AudioService, SoundId } from './types';

export type { AudioService, SoundId } from './types';

const files: Record<SoundId, AudioSource> = {
  tap: require('../../../assets/audio/tap.wav'),
  paper: require('../../../assets/audio/paper.wav'),
  stamp: require('../../../assets/audio/stamp.wav'),
  correct: require('../../../assets/audio/correct.wav'),
  wrong: require('../../../assets/audio/wrong.wav'),
  coin: require('../../../assets/audio/coin.wav'),
  chime: require('../../../assets/audio/chime.wav'),
  finish: require('../../../assets/audio/finish.wav'),
};
const lounge: AudioSource = require('../../../assets/audio/lounge.m4a');

export function createDeviceAudio(): AudioService {
  return createAudio({
    setUp: () =>
      setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false }),
    createEffect: (sound) => createAudioPlayer(files[sound]),
    createMusic: () => createAudioPlayer(lounge),
  });
}
