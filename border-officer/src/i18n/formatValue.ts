import type { ContentPack, FieldFormat, Value } from '@/engine';

import type { Translator } from '.';

/** Turns a raw field value into words. */
export function formatValue(translator: Translator, format: FieldFormat, field: string, value: Value): string {
  const { t, content, date } = translator;
  switch (format) {
    case 'date':
      return date(Number(value));
    case 'days':
      return t('desk.days', { n: Number(value) });
    case 'key':
      return content(`${field}.${String(value)}`);
    case 'seal':
      return content(`seal.${String(value)}`);
    case 'items':
      return Array.isArray(value) && value.length > 0
        ? value.map((itemId) => content(`item.${itemId}.name`)).join(', ')
        : t('desk.none');
    case 'text':
      return String(value);
  }
}

export function fieldFormat(pack: ContentPack, doc: string, field: string): FieldFormat {
  return pack.documents.find((entry) => entry.id === doc)?.fields.find((entry) => entry.id === field)?.format ?? 'text';
}
