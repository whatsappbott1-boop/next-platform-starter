import { Text as NativeText, StyleSheet, type TextProps } from 'react-native';

import { colors } from './theme';

type Variant = keyof typeof variants;

interface Props extends TextProps {
  readonly variant?: Variant;
  readonly color?: string;
  readonly center?: boolean;
}

/** Text with the game's type scale. Grows with the system font size, up to a readable limit. */
export function Text({ variant = 'body', color = colors.ink, center = false, style, ...rest }: Props) {
  return (
    <NativeText
      maxFontSizeMultiplier={1.3}
      {...rest}
      style={[variants[variant], { color }, center && styles.center, style]}
    />
  );
}

const styles = StyleSheet.create({ center: { textAlign: 'center' } });

const variants = StyleSheet.create({
  hero: { fontSize: 38, lineHeight: 42, fontWeight: '900', letterSpacing: -0.5 },
  title: { fontSize: 24, lineHeight: 29, fontWeight: '900' },
  heading: { fontSize: 17, lineHeight: 22, fontWeight: '800' },
  body: { fontSize: 15, lineHeight: 21, fontWeight: '500' },
  strong: { fontSize: 15, lineHeight: 20, fontWeight: '800' },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  label: { fontSize: 11, lineHeight: 14, fontWeight: '800', letterSpacing: 0.2 },
});
