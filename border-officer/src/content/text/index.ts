import { baseEn } from './base.en';
import { baseTr } from './base.tr';
import { extrasEn } from './extras.en';
import { extrasTr } from './extras.tr';

export type ContentKey = keyof typeof baseTr | keyof typeof extrasTr;

/** Everything that comes from the content, by language. Buttons and labels live in `i18n/ui.*.ts`. */
export const texts = {
  tr: { ...baseTr, ...extrasTr },
  en: { ...baseEn, ...extrasEn },
} as const;
