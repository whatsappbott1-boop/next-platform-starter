import { getLocales } from 'expo-localization';

import { texts, type ContentKey } from '@/content/text';
import type { Line } from '@/engine';

import { isLanguage, type Language } from './languages';
import { uiDe } from './ui.de';
import { uiEn } from './ui.en';
import { uiEs } from './ui.es';
import { uiTr, type UiKey } from './ui.tr';

export { languages, type Language } from './languages';
export type Params = Readonly<Record<string, string | number>>;

export const dictionaries: Record<Language, Readonly<Record<string, string>>> = {
  tr: { ...uiTr, ...texts.tr },
  en: { ...uiEn, ...texts.en },
  de: { ...uiDe, ...texts.de },
  es: { ...uiEs, ...texts.es },
};

const MONTHS: Record<Language, readonly string[]> = {
  tr: ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  de: ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'],
  es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'],
};

const DATES: Record<Language, (day: number, month: string, year: number) => string> = {
  tr: (day, month, year) => `${day} ${month} ${year}`,
  en: (day, month, year) => `${month} ${day}, ${year}`,
  de: (day, month, year) => `${day}. ${month} ${year}`,
  es: (day, month, year) => `${day} ${month} ${year}`,
};

export function deviceLanguage(): Language {
  const code = getLocales()[0]?.languageCode;
  return isLanguage(code) ? code : 'en';
}

export interface Translator {
  readonly language: Language;
  /** Interface or content text with a key known at compile time. */
  t(key: UiKey | ContentKey, params?: Params): string;
  /** Content text whose key is built from data, e.g. `item.${id}.name`. Tests prove these exist. */
  content(key: string, params?: Params): string;
  /** Something a traveler says. Items and countries in the parameters become words. */
  say(line: Line): string;
  number(value: number): string;
  /** A date given as whole days since 1970. */
  date(day: number): string;
  duration(ms: number): string;
}

function fill(text: string, params: Params | undefined): string {
  return params ? text.replace(/\{(\w+)\}/g, (match, name: string) => String(params[name] ?? match)) : text;
}

/** Another airport may say things its own way: `polar.type.chef` comes before `type.chef`. */
export function createTranslator(language: Language, airport = ''): Translator {
  const dictionary = dictionaries[language];
  const lookup = (key: string, params?: Params) => fill(dictionary[`${airport}.${key}`] ?? dictionary[key] ?? key, params);
  return {
    language,
    t: lookup,
    content: lookup,
    say: (line) => {
      const words = Object.entries(line.params).map(([name, value]) => {
        if (name === 'item') return [name, lookup(`item.${value}.inline`)];
        return [name, name === 'country' ? lookup(`country.${value}`) : value];
      });
      return lookup(line.text, Object.fromEntries(words) as Params);
    },
    number: (value) => String(value).replace(/\B(?=(\d{3})+$)/g, language === 'en' ? ',' : '.'),
    date: (day) => {
      const date = new Date(day * 86_400_000);
      return DATES[language](date.getUTCDate(), MONTHS[language][date.getUTCMonth()] ?? '', date.getUTCFullYear());
    },
    duration: (ms) => {
      const seconds = Math.round(ms / 1000);
      return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    },
  };
}
