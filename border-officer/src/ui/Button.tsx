import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { iconShapes, type IconName } from './art/iconShapes';
import { Glyph } from './art/Glyph';
import { Text } from './Text';
import { colors, TOUCH } from './theme';

type Tone = 'primary' | 'secondary' | 'reward' | 'danger' | 'ghost';

const tones: Record<Tone, { readonly face: string; readonly edge: string; readonly text: string }> = {
  primary: { face: colors.violet, edge: colors.violetDark, text: '#FFFFFF' },
  secondary: { face: '#FFFFFF', edge: colors.line, text: colors.ink },
  reward: { face: colors.sun, edge: '#D9A41F', text: colors.ink },
  danger: { face: '#FFFFFF', edge: '#F0B7C6', text: colors.bad },
  ghost: { face: 'transparent', edge: 'transparent', text: colors.ink },
};

interface ButtonProps {
  readonly label: string;
  readonly onPress: () => void;
  readonly tone?: Tone;
  readonly icon?: IconName;
  readonly disabled?: boolean;
  readonly note?: string;
  readonly small?: boolean;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

export function Button({ label, onPress, tone = 'primary', icon, disabled = false, note, small = false, testID, style }: ButtonProps) {
  const look = tones[tone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={note ? `${label}. ${note}` : label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        small && styles.small,
        { backgroundColor: look.face, borderBottomColor: look.edge },
        look.face === '#FFFFFF' && { borderWidth: 1.5, borderBottomWidth: 4, borderColor: look.edge },
        pressed && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      {icon && <Glyph shape={iconShapes[icon]} size={small ? 18 : 22} color={look.text} contrast={look.face} />}
      <View style={styles.words}>
        <Text variant={small ? 'strong' : 'heading'} color={look.text} center={!icon}>
          {label}
        </Text>
        {note && (
          <Text variant="small" color={look.text} center={!icon}>
            {note}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

/** Buttons next to each other. They wrap when a language or a large font needs more room. */
export function ButtonRow({ children }: { readonly children: ReactNode }) {
  return <View style={styles.buttonRow}>{children}</View>;
}

interface IconButtonProps {
  readonly icon: IconName;
  readonly label: string;
  readonly onPress: () => void;
  readonly testID?: string;
  readonly color?: string;
  readonly face?: string;
  readonly children?: ReactNode;
}

export function IconButton({ icon, label, onPress, testID, color = colors.ink, face = '#FFFFFF', children }: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.icon, { backgroundColor: face }, pressed && styles.pressed]}
    >
      <Glyph shape={iconShapes[icon]} size={22} color={color} contrast={face} />
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 54,
    borderRadius: 18,
    borderBottomWidth: 4,
    paddingHorizontal: 18,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  small: { minHeight: 50, paddingHorizontal: 10, gap: 6 },
  words: { flexShrink: 1 },
  buttonRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  icon: { width: TOUCH, height: TOUCH, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ translateY: 2 }], opacity: 0.85 },
  disabled: { opacity: 0.45 },
});
