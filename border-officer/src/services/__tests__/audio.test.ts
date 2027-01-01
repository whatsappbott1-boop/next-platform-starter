import { createAudio, type AudioSdk, type Player } from '../audio/createAudio';

function fakeSdk(change: Partial<AudioSdk> = {}) {
  const log: string[] = [];
  const player = (name: string): Player => ({
    volume: 1,
    loop: false,
    play: () => void log.push(`play ${name}`),
    pause: () => void log.push(`pause ${name}`),
    seekTo: async () => void log.push(`rewind ${name}`),
    remove: () => void log.push(`remove ${name}`),
  });
  const sdk: AudioSdk = {
    setUp: async () => void log.push('set up'),
    createEffect: (sound) => player(sound),
    createMusic: () => player('music'),
    ...change,
  };
  return { sdk, log };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('sound', () => {
  it('sets the phone up once and rewinds an effect that is used again', async () => {
    const { sdk, log } = fakeSdk();
    const audio = createAudio(sdk);
    expect(log).toEqual([]);
    audio.play('stamp');
    await settle();
    audio.play('stamp');
    await settle();
    expect(log).toEqual(['set up', 'play stamp', 'rewind stamp', 'play stamp']);
  });

  it('lets one person speak at a time, and remembers only a few voices', async () => {
    const { sdk, log } = fakeSdk();
    const audio = createAudio(sdk);
    for (const sound of ['voice1short', 'tap', 'voice1long', 'voice2short', 'voice1short', 'voice3short', 'voice4short'] as const) {
      audio.play(sound);
      await settle();
    }
    expect(log).toEqual([
      'set up',
      'play voice1short',
      'play tap',
      'pause voice1short',
      'play voice1long',
      'pause voice1long',
      'play voice2short',
      'pause voice2short',
      'rewind voice1short',
      'play voice1short',
      'pause voice1short',
      'play voice3short',
      'pause voice3short',
      'remove voice1long',
      'play voice4short',
    ]);
  });

  it('starts and pauses the same music, and only when something changes', async () => {
    const { sdk, log } = fakeSdk();
    const audio = createAudio(sdk);
    audio.setMusic(false);
    for (const wanted of [true, true, false, true]) {
      audio.setMusic(wanted);
      await settle();
    }
    expect(log).toEqual(['set up', 'play music', 'pause music', 'play music']);
  });

  it('stays silent when the music is switched off while the phone gets ready', async () => {
    const { sdk, log } = fakeSdk();
    const audio = createAudio(sdk);
    audio.setMusic(true);
    audio.setMusic(false);
    await settle();
    expect(log).toEqual(['set up']);
  });

  it('never breaks the game', async () => {
    const boom = () => {
      throw new Error('no speaker');
    };
    const audio = createAudio(fakeSdk({ setUp: () => Promise.reject(new Error('no session')), createEffect: boom, createMusic: boom }).sdk);
    expect(() => {
      audio.play('tap');
      audio.setMusic(true);
      audio.setMusic(false);
    }).not.toThrow();
    await settle();
  });
});
