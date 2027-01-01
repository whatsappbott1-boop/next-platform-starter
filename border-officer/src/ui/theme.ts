import { StyleSheet } from 'react-native';

/** "Candy terminal": bright, rounded airport signage on a pastel sky. */
export const colors = {
  ink: '#221C52',
  inkSoft: '#5A5488',
  skyTop: '#BFE4FF',
  skyBottom: '#FFF1DC',
  paper: '#FFFFFF',
  paperTint: '#F4F1FF',
  line: '#D9D3F2',
  violet: '#5A45E8',
  violetDark: '#3F2DBB',
  sun: '#FFD15C',
  mint: '#66E0B8',
  orange: '#FFA566',
  pink: '#FF8FAA',
  good: '#0B7A57',
  goodTint: '#DDF8EE',
  bad: '#B4234C',
  badTint: '#FFE4EB',
  screen: '#101B3D',
  screenLine: '#2C3F78',
  screenText: '#DCE8FF',
} as const;

export const decisionColors: Readonly<Record<string, string>> = {
  pass: colors.mint,
  fine: colors.sun,
  seize: colors.orange,
  detain: colors.pink,
};

/** The same decisions as ink on white paper, dark enough to be read. */
export const decisionInks: Readonly<Record<string, string>> = {
  pass: colors.good,
  fine: '#8A5A00',
  seize: '#A8480B',
  detain: colors.bad,
};

export const materialColors: Readonly<Record<string, string>> = {
  organic: '#FFB057',
  plastic: '#5FE3A1',
  metal: '#6FB7FF',
};

export const tagColors: Readonly<Record<string, string>> = {
  everyday: '#D9F5E8',
  prohibited: '#FFC9D5',
  valuable: '#FFE7A6',
  food: '#FFD9BD',
  medicine: '#D5E6FF',
  living: '#D3F2C2',
  stolen: '#FFC9D5',
  hot: '#FFC9D5',
  warm: '#D9F5E8',
  sample: '#D5E6FF',
};

/** Smallest side of anything that can be tapped, in dp. */
export const TOUCH = 48;

export const shadow = StyleSheet.create({
  card: {
    boxShadow: '0px 3px 0px rgba(34, 28, 82, 0.12)',
  },
});
