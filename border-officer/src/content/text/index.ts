import { baseDe } from './base.de';
import { baseEn } from './base.en';
import { baseEs } from './base.es';
import { baseTr } from './base.tr';
import { extrasDe } from './extras.de';
import { extrasEn } from './extras.en';
import { extrasEs } from './extras.es';
import { extrasTr } from './extras.tr';
import { polarDe } from './polar.de';
import { polarEn } from './polar.en';
import { polarEs } from './polar.es';
import { polarTr } from './polar.tr';

export type ContentKey = keyof typeof baseTr | keyof typeof extrasTr | keyof typeof polarTr;

/** Everything that comes from the content, by language. Buttons and labels live in `i18n/ui.*.ts`. */
export const texts = {
  tr: { ...baseTr, ...extrasTr, ...polarTr },
  en: { ...baseEn, ...extrasEn, ...polarEn },
  de: { ...baseDe, ...extrasDe, ...polarDe },
  es: { ...baseEs, ...extrasEs, ...polarEs },
} as const;
