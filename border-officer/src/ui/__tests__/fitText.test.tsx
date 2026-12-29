import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';

import { FitText } from '../Text';

const before = Dimensions.get('window');
const phone = (fontScale: number) => Dimensions.set({ window: { width: 320, height: 568, scale: 2, fontScale } });
afterAll(() => Dimensions.set({ window: before }));

const sizeOf = async (children: string, keep: 'line' | 'word', width: number) => {
  await render(
    <FitText size={12} keep={keep} maxFontSizeMultiplier={1.1}>
      {children}
    </FitText>,
  );
  const text = screen.getByText(children);
  await act(async () => void fireEvent(text, 'layout', { nativeEvent: { layout: { width } } }));
  return StyleSheet.flatten(screen.getByText(children).props.style).fontSize;
};

it('keeps the size when there is room, and shrinks only as far as the longest word needs', async () => {
  phone(1);
  expect(await sizeOf('Geçir', 'word', 68)).toBe(12);
  expect(await sizeOf('Dejar pasar', 'word', 68)).toBe(12);
  expect(await sizeOf('Durchlassen', 'word', 71)).toBe(10);
  expect(await sizeOf('Dejar pasar', 'line', 68)).toBe(9);
});

it('counts in the font size of the phone, but only as far as the text follows it', async () => {
  phone(2);
  expect(await sizeOf('Durchlassen', 'word', 78)).toBe(10);
});
