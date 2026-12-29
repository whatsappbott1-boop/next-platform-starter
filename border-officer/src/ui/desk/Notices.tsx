import { StyleSheet, View } from 'react-native';

import { currentCase, type GameCase, type ShiftState } from '@/engine';
import { useTranslator } from '@/state/GameProvider';

import { iconShapes, type IconName } from '../art/iconShapes';
import { Glyph } from '../art/Glyph';
import { Button } from '../Button';
import { Dialog } from '../Dialog';
import { Text } from '../Text';
import { colors } from '../theme';

export interface Notice {
  readonly icon: IconName;
  /** Text ids. */
  readonly title: string;
  readonly text: string;
  readonly reminder?: string;
}

/** What has to be said before this traveler is looked at. A second chance does not say it again. */
export function noticesFor(shift: ShiftState): readonly Notice[] {
  if (shift.retriedCase === shift.index) return [];
  const { event, order } = currentCase(shift);
  const begins = event !== null && shift.cases[shift.index - 1]?.event !== event;
  return [
    ...(begins ? [{ icon: 'alert', title: `event.${event}.title`, text: `event.${event}.text` } as const] : []),
    ...(order ? [{ icon: 'chief', title: 'desk.order', text: `order.${order.id}.note`, reminder: 'desk.order.reminder' } as const] : []),
  ];
}

/** The clock waits while this is open. */
export function NoticeDialog({ notice, onClose }: { readonly notice: Notice; readonly onClose: () => void }) {
  const { t, content } = useTranslator();
  return (
    <Dialog title={content(notice.title)} onClose={onClose} testID="notice">
      <View style={styles.icon}>
        <Glyph shape={iconShapes[notice.icon]} size={44} color={colors.violet} contrast="#FFFFFF" />
      </View>
      <Text center testID="notice-text">
        {content(notice.text)}
      </Text>
      {notice.reminder !== undefined && (
        <Text variant="small" color={colors.inkSoft} center>
          {content(notice.reminder)}
        </Text>
      )}
      <Button label={t('desk.notice.ok')} onPress={onClose} testID="notice-ok" />
    </Dialog>
  );
}

/** Stays on the desk while something unusual is going on. */
export function EventNote({ person }: { readonly person: GameCase }) {
  const { content } = useTranslator();
  if (person.event === null) return null;
  return (
    <View style={styles.note} testID={`event-${person.event}`}>
      <Glyph shape={iconShapes.alert} size={20} color={colors.ink} contrast={colors.sun} />
      <Text variant="small" style={styles.words}>
        {content(`event.${person.event}.short`)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { alignItems: 'center' },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.sun, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 10 },
  words: { flex: 1 },
});
