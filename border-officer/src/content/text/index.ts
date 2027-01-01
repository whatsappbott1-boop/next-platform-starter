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
import { voicesDe } from './voices.de';
import { voicesEn } from './voices.en';
import { voicesEs } from './voices.es';
import { voicesTr } from './voices.tr';

export type ContentKey = keyof typeof baseTr | keyof typeof extrasTr | keyof typeof polarTr | keyof typeof voicesTr;

/** Everything that comes from the content, by language. Buttons and labels live in `i18n/ui.*.ts`. */
export const texts = {
  tr: { ...baseTr, ...extrasTr, ...polarTr, ...voicesTr },
  en: { ...baseEn, ...extrasEn, ...polarEn, ...voicesEn },
  de: { ...baseDe, ...extrasDe, ...polarDe, ...voicesDe },
  es: { ...baseEs, ...extrasEs, ...polarEs, ...voicesEs },
} as const;
