import type { ContentPack, DocumentDef, FieldFormat, Value } from '@/engine';

import type { Translator } from '.';

type Field = Pick<DocumentDef['fields'][number], 'id' | 'format' | 'words'>;

/** Turns a raw field value into words. */
export function formatValue(translator: Translator, { id, format, words }: Field, value: Value): string {
  const { t, content, date } = translator;
  switch (format) {
    case 'date':
      return date(Number(value));
    case 'days':
      return t('desk.days', { n: Number(value) });
    case 'pieces':
      return t('desk.item.qty', { n: Number(value) });
    case 'key':
      return content(`${words ?? id}.${String(value)}`);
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

export function fieldOf(pack: ContentPack, doc: string, field: string): Field {
  const format: FieldFormat = 'text';
  return pack.documents.find((entry) => entry.id === doc)?.fields.find((entry) => entry.id === field) ?? { id: field, format };
}
