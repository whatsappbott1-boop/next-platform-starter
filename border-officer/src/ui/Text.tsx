import { useState } from 'react';
import { Text as NativeText, StyleSheet, useWindowDimensions, type TextProps } from 'react-native';

import { colors } from './theme';

type Variant = keyof typeof variants;

interface Props extends TextProps {
  readonly variant?: Variant;
  readonly color?: string;
  readonly center?: boolean;
}

/** How far text follows the system font size. */
const MAX_GROWTH = 1.3;
/** Marks in long German words where a line may end. */
const SOFT_HYPHEN = '\u00AD';

/** Text with the game's type scale. Grows with the system font size, up to a readable limit. */
export function Text({ variant = 'body', color = colors.ink, center = false, style, ...rest }: Props) {
  const words = [rest.children].flat();
  return (
    <NativeText
      maxFontSizeMultiplier={MAX_GROWTH}
      // Android ignores soft hyphens otherwise and breaks the word anywhere.
      android_hyphenationFrequency={words.some((word) => typeof word === 'string' && word.includes(SOFT_HYPHEN)) ? 'normal' : 'none'}
      {...rest}
      style={[variants[variant], { color }, center && styles.center, style]}
    />
  );
}

/** Width of a bold letter as a share of the font size, on the safe side. Titles are bolder than labels. */
const LETTER = { word: 0.64, line: 0.68 } as const;

interface FitProps extends Omit<Props, 'children'> {
  readonly children: string;
  /** Size to use when there is room for it. */
  readonly size: number;
  /** `line`: everything on one line. `word`: may wrap, but never inside a word. */
  readonly keep: 'line' | 'word';
}

/** Text that gets a little smaller instead of being cut off or broken in the middle of a word. */
export function FitText({ children, size, keep, style, maxFontSizeMultiplier = MAX_GROWTH, ...rest }: FitProps) {
  const [width, setWidth] = useState<number | null>(null);
  const growth = Math.min(useWindowDimensions().fontScale, maxFontSizeMultiplier ?? MAX_GROWTH);
  const longest = keep === 'line' ? children.length : Math.max(...children.split(' ').map((word) => word.length));
  const fitting = width === null ? size : Math.floor((width / (longest * LETTER[keep] * growth)) * 2) / 2;
  const fontSize = Math.min(size, fitting);
  return (
    <Text
      {...rest}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      numberOfLines={keep === 'line' ? 1 : 2}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      style={[style, styles.stretch, { fontSize, lineHeight: Math.round(fontSize * 1.22) }]}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({ center: { textAlign: 'center' }, stretch: { alignSelf: 'stretch' } });

const variants = StyleSheet.create({
  hero: { fontSize: 38, lineHeight: 42, fontWeight: '900', letterSpacing: -0.5 },
  title: { fontSize: 24, lineHeight: 29, fontWeight: '900' },
  heading: { fontSize: 17, lineHeight: 22, fontWeight: '800' },
  body: { fontSize: 15, lineHeight: 21, fontWeight: '500' },
  strong: { fontSize: 15, lineHeight: 20, fontWeight: '800' },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  label: { fontSize: 11, lineHeight: 14, fontWeight: '800', letterSpacing: 0.2 },
});
