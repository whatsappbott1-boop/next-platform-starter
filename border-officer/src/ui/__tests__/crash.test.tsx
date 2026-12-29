import AsyncStorage from '@react-native-async-storage/async-storage';
import { Slot } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Linking, Text } from 'react-native';

import { LEGAL } from '@/config/legal';
import { pack } from '@/content';
import { newCareer, startShift } from '@/engine';
import { SAVE_KEY } from '@/state/gameStore';
import { newSave, parseSave, serializeSave } from '@/state/save';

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
    serializeSave({ ...newSave(11), career, shift: startShift(pack, career), ageGroup: 'adult' }),
  );
});
afterEach(() => jest.restoreAllMocks());

it('explains an error instead of showing a white page, and opens the game again', async () => {
  await open();
  expect(await screen.findByTestId('crash')).toHaveTextContent(/A traveler without a passport/);
  broken = false;
  await press('crash-retry');
  expect(await screen.findByText('Back at work')).toBeTruthy();
  expect(parseSave((await AsyncStorage.getItem(SAVE_KEY)) ?? '')?.shift).not.toBeNull();
});

it('can restart the shift without touching the career', async () => {
  await open();
  await screen.findByTestId('crash');
  broken = false;
  await press('crash-restart');
  expect(await screen.findByText('Back at work')).toBeTruthy();
  expect(parseSave((await AsyncStorage.getItem(SAVE_KEY)) ?? '')).toMatchObject({ career: { day: 6, money: 340 }, shift: null });
});

describe('the report by e-mail', () => {
  const contact = LEGAL.contact;
  afterEach(() => {
    LEGAL.contact = contact;
  });

  it('is not offered while there is no address', async () => {
    LEGAL.contact = '';
    await open();
    await screen.findByTestId('crash');
    expect(screen.queryByTestId('crash-report')).toBeNull();
  });

  it('opens a ready-made mail with the error and the versions, and nothing else', async () => {
    LEGAL.contact = 'help@example.com';
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await open();
    await press('crash-report');
    const mail = new URL(String(openURL.mock.calls[0]?.[0]));
    expect([mail.protocol, mail.pathname]).toEqual(['mailto:', 'help@example.com']);
    expect(mail.searchParams.get('body')).toMatch(/ · ios.*\r\nError: A traveler without a passport/);
    expect(mail.href.length).toBeLessThan(3_000);
  });

  it('shows the address when the phone has no mail app', async () => {
    LEGAL.contact = 'help@example.com';
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no app'));
    await open();
    await press('crash-report');
    expect(await screen.findByText('help@example.com')).toBeTruthy();
  });
});
