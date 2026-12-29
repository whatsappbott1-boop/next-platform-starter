import AsyncStorage from '@react-native-async-storage/async-storage';
import { Slot } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';

import { pack } from '@/content';
import { newCareer, startShift } from '@/engine';
import { SAVE_KEY } from '@/state/gameStore';
import { DEFAULT_SETTINGS, parseSave, serializeSave } from '@/state/save';

import { Crash } from '../Crash';

const career = { ...newCareer(pack, 11), day: 6, money: 340, guideDone: true };
let broken = true;

function Page() {
  if (broken) throw new Error('A traveler without a passport');
  return <Text>Back at work</Text>;
}

const open = () => renderRouter({ _layout: { default: () => <Slot />, ErrorBoundary: Crash }, index: Page });
const press = async (id: string) => {
  const button = await screen.findByTestId(id);
  await act(async () => void fireEvent.press(button));
};

beforeEach(async () => {
  broken = true;
  // React reports every caught error. That is the point of this test.
  jest.spyOn(console, 'error').mockImplementation(() => {});
  await AsyncStorage.setItem(
    SAVE_KEY,
    serializeSave(pack, { career, shift: startShift(pack, career), guide: [], settings: DEFAULT_SETTINGS, ageGroup: 'adult' }),
  );
});
afterEach(() => jest.restoreAllMocks());

it('explains an error instead of showing a white page, and opens the game again', async () => {
  await open();
  expect(await screen.findByTestId('crash')).toHaveTextContent(/A traveler without a passport/);
  broken = false;
  await press('crash-retry');
  expect(await screen.findByText('Back at work')).toBeTruthy();
  expect(parseSave(pack, (await AsyncStorage.getItem(SAVE_KEY)) ?? '')?.shift).not.toBeNull();
});

it('can restart the shift without touching the career', async () => {
  await open();
  await screen.findByTestId('crash');
  broken = false;
  await press('crash-restart');
  expect(await screen.findByText('Back at work')).toBeTruthy();
  expect(parseSave(pack, (await AsyncStorage.getItem(SAVE_KEY)) ?? '')).toMatchObject({ career: { day: 6, money: 340 }, shift: null });
});
