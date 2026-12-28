import { getLocales } from 'expo-localization';

import { en } from '@/content/text/en';
import { tr, type ContentKey } from '@/content/text/tr';
import type { Line } from '@/engine';

import { uiEn } from './ui.en';
import { uiTr, type UiKey } from './ui.tr';

export type Language = 'tr' | 'en';
export type Params = Readonly<Record<string, string | number>>;

export const languages: readonly { readonly id: Language; readonly label: string }[] = [
  { id: 'tr', label: 'Türkçe' },
  { id: 'en', label: 'English' },
];

export const dictionaries: Record<Language, Readonly<Record<string, string>>> = {
  tr: { ...uiTr, ...tr },
  en: { ...uiEn, ...en },
};

const MONTHS: Record<Language, readonly string[]> = {
  tr: ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};

export function deviceLanguage(): Language {
  return getLocales()[0]?.languageCode === 'tr' ? 'tr' : 'en';
}

export interface Translator {
  readonly language: Language;
  /** Interface or content text with a key known at compile time. */
  t(key: UiKey | ContentKey, params?: Params): string;
  /** Content text whose key is built from data, e.g. `item.${id}.name`. Tests prove these exist. */
  content(key: string, params?: Params): string;
  /** Something a traveler says. Item ids in the parameters become words. */
  say(line: Line): string;
  number(value: number): string;
  /** A date given as whole days since 1970. */
  date(day: number): string;
  duration(ms: number): string;
}

function fill(text: string, params: Params | undefined): string {
  return params ? text.replace(/\{(\w+)\}/g, (match, name: string) => String(params[name] ?? match)) : text;
}

export function createTranslator(language: Language): Translator {
  const dictionary = dictionaries[language];
  const lookup = (key: string, params?: Params) => fill(dictionary[key] ?? key, params);
  return {
    language,
    t: lookup,
    content: lookup,
    say: (line) => {
      const { item, ...rest } = line.params;
      return lookup(line.text, item === undefined ? rest : { ...rest, item: lookup(`item.${item}.inline`) });
    },
    number: (value) => String(value).replace(/\B(?=(\d{3})+$)/g, language === 'tr' ? '.' : ','),
    date: (day) => {
      const date = new Date(day * 86_400_000);
      const month = MONTHS[language][date.getUTCMonth()] ?? '';
      return language === 'tr'
        ? `${date.getUTCDate()} ${month} ${date.getUTCFullYear()}`
        : `${month} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
    },
    duration: (ms) => {
      const seconds = Math.round(ms / 1000);
      return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    },
  };
}
