import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { BackHandler, Dimensions } from 'react-native';

import { pack } from '@/content';
import { currentCase, newCareer, reduceShift, startShift } from '@/engine';
import { createTranslator } from '@/i18n';
import { SAVE_KEY } from '@/state/gameStore';
import { DEFAULT_SETTINGS, newSave, parseSave, serializeSave, type SaveData } from '@/state/save';

const store = async (data: Partial<SaveData>) =>
  AsyncStorage.setItem(
    SAVE_KEY,
    serializeSave({ ...newSave(11), settings: { ...DEFAULT_SETTINGS, language: 'en' }, ageGroup: 'adult', ...data }),
  );
const stored = async () => {
  const raw = await AsyncStorage.getItem(SAVE_KEY);
  return raw === null ? null : parseSave(raw);
};
const tap = async (id: string) => {
  const node = await screen.findByTestId(id);
  await act(async () => {
    fireEvent.press(node);
  });
};
const open = async () => {
  await renderRouter('./src/app');
  await screen.findByTestId('play');
};

jest.setTimeout(30_000);
beforeEach(() => AsyncStorage.clear());

it('teaches the first traveler, judges the decision and explains it', async () => {
  await store({});
  await open();
  await tap('play');
  await tap('start-shift');
  expect(await screen.findByTestId('guide-rules')).toBeTruthy();
  expect(screen.getByTestId('highlight-tab:rules')).toBeTruthy();
  for (const [target, guide] of [
    ['tab-rules', 'bag'],
    ['tab-bag', 'inspect'],
    ['item-fireworks', 'talk'],
    ['tab-talk', 'ask'],
    ['ask-contents', 'seize'],
  ] as const) {
    await tap(target);
    expect(screen.getByTestId(`guide-${guide}`)).toBeTruthy();
  }
  await tap('decide-seize');
  expect(await screen.findByText('Good call!')).toBeTruthy();
  expect(screen.getByText(createTranslator('en').content('rule.prohibited.why'))).toBeTruthy();
  await tap('next');
  expect(await screen.findByTestId('guide-nerves')).toBeTruthy();
  await tap('guide-skip');
  expect(screen.queryByTestId('guide-nerves')).toBeNull();
});

describe('a later day', () => {
  const career = { ...newCareer(pack, 11), day: 6, guideDone: true };
  const shift = startShift(pack, career);
  const person = currentCase(shift);
  const wrong = person.truth.decision === 'pass' ? 'fine' : 'pass';

  it('continues where the player left off', async () => {
    const later = reduceShift(pack, reduceShift(pack, shift, { type: 'decide', decision: person.truth.decision, elapsedMs: 9_000 }), { type: 'next' });
    await store({ career, shift: later });
    await open();
    await tap('play');
    expect((await screen.findByTestId('progress')).props.accessibilityLabel).toBe('Traveler 2 of 8');
    expect(screen.getByTestId('field-passport-name')).toHaveTextContent(currentCase(later).name);
  });

  it('opens the pause dialog with the Android back button and leaves the shift saved', async () => {
    const handlers: Parameters<typeof BackHandler.addEventListener>[1][] = [];
    const listen = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
      handlers.push(handler);
      return { remove: () => void handlers.splice(handlers.indexOf(handler), 1) };
    });
    await store({ career, shift });
    await open();
    await tap('play');
    await screen.findByTestId('tab-docs');
    // Android asks the newest listener first.
    await act(async () => void expect(handlers.at(-1)?.({} as never)).toBe(true));
    listen.mockRestore();
    expect(await screen.findByTestId('pause-dialog')).toBeTruthy();
    await tap('quit');
    expect(await screen.findByTestId('play')).toHaveTextContent(/Back to your shift/);
    expect((await stored())?.shift).toEqual(shift);
  });

  it('offers a second chance before it gives the answer away', async () => {
    await store({ career, shift });
    await open();
    await tap('play');
    await tap(`decide-${wrong}`);
    expect(await screen.findByText('Second chance')).toBeTruthy();
    expect(screen.queryByText('Right decision')).toBeNull();
    expect(screen.queryByTestId('why')).toBeNull();
    // Their face would tell it too.
    expect(screen.queryByTestId('reaction')).toBeNull();
    // No ad module in this environment: the game says so and goes on.
    await tap('watch-second');
    expect(await screen.findByText(createTranslator('en').t('offer.unavailable'))).toBeTruthy();
    await tap('accept');
    expect(await screen.findByText('Right decision')).toBeTruthy();
    expect(screen.getByTestId('reaction')).toBeTruthy();
    await tap('next');
    expect((await screen.findByTestId('progress')).props.accessibilityLabel).toBe('Traveler 2 of 8');
  });

  it('gives the traveler the last word, and counts right decisions in a row', async () => {
    const proud = { ...career, streak: 4 };
    await store({ career: proud, shift: startShift(pack, proud) });
    await open();
    await tap('play');
    expect(await screen.findByTestId('desk-streak')).toHaveTextContent('4');
    await tap(`decide-${person.truth.decision}`);
    expect(await screen.findByTestId('reaction')).toHaveTextContent(/\w/);
    expect(screen.getByTestId('stamp')).toHaveTextContent(createTranslator('en').content(`decision.${person.truth.decision}`));
    expect(screen.getByTestId('streak')).toHaveTextContent('5 right in a row');
    expect(screen.getByTestId('streak-bonus')).toHaveTextContent('+6 Streak bonus');
  });

  it('keeps the answers next to the documents on a phone, and lets things in the bag have a story', async () => {
    const phone = { width: 390, height: 844, scale: 1, fontScale: 1 };
    const size = jest.spyOn(Dimensions, 'get').mockReturnValue(phone);
    await store({ career, shift });
    await open();
    await tap('play');
    expect(screen.queryByTestId('said')).toBeNull();
    await tap('tab-talk');
    for (const id of ['origin', 'nerves']) await tap(`ask-${id}`);
    const answer = person.answers['origin'];
    const words = createTranslator('en').say(answer ?? person.greeting);
    await tap('tab-docs');
    expect(screen.getByTestId('said-origin')).toHaveTextContent(words);
    // Being nervous cannot be compared with a document.
    expect(screen.queryByTestId('said-nerves')).toBeNull();
    await tap('tab-bag');
    for (const { itemId } of person.evidence.items) await tap(`item-${itemId}`);
    expect(screen.getByTestId('speech')).not.toHaveTextContent(createTranslator('en').say(person.answers['nerves'] ?? person.greeting));
    size.mockRestore();
  });

  it('switches the language at once and remembers it', async () => {
    await store({ career });
    await open();
    await tap('menu-settings');
    await tap('language-tr');
    expect(await screen.findByText('Ayarlar')).toBeTruthy();
    expect((await stored())?.settings.language).toBe('tr');
  });

  it('asks the age before the first day with ads, and only once', async () => {
    await store({ career: { ...career, day: 3 }, ageGroup: null });
    await open();
    await tap('play');
    expect(await screen.findByTestId('age')).toBeTruthy();
    expect(screen.queryByTestId('start-shift')).toBeNull();
    for (const key of ['1', '9', '9', '9']) await tap(`age-${key}`);
    await tap('age-next');
    expect(await screen.findByTestId('start-shift')).toBeTruthy();
    const save = await AsyncStorage.getItem(SAVE_KEY);
    expect(parseSave(save ?? '')?.ageGroup).toBe('adult');
    // The year itself is nobody's business.
    expect(save).not.toContain('1999');
  });

  it('shows the privacy policy without a connection', async () => {
    await store({ career });
    await open();
    await tap('menu-settings');
    await tap('privacy-policy');
    expect(await screen.findByText('Privacy policy')).toBeTruthy();
    expect(screen.getByText(/no account and no server/)).toBeTruthy();
  });

  it('starts the music, and stops it when the player does not want it', async () => {
    const { createAudioPlayer } = jest.requireMock<{ createAudioPlayer: jest.Mock }>('expo-audio');
    createAudioPlayer.mockClear();
    await store({ career });
    await open();
    const music = createAudioPlayer.mock.results[0]?.value;
    expect(music).toMatchObject({ loop: true });
    expect(music.play).toHaveBeenCalled();
    music.pause.mockClear();
    await tap('menu-settings');
    await tap('toggle-music');
    expect(music.pause).toHaveBeenCalled();
  });
});
