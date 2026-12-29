import { StyleSheet, View } from 'react-native';

import { ambitions } from '@/content/ambitions';
import type { ShiftMode } from '@/engine';
import { useGame, useTranslator } from '@/state/GameProvider';

import { Glyph } from './art/Glyph';
import { iconShapes, type IconName } from './art/iconShapes';
import { OfficePiece } from './art/Office';
import { Card } from './Card';
import { Text } from './Text';
import { colors } from './theme';

/** Album entries, achievements and the weekly goal that the last shift has brought. */
export function WhatsNew({ mode }: { readonly mode: ShiftMode }) {
  const { t, content, number } = useTranslator();
  const news = useGame((state) => (state.finished === mode ? state.profile.news : null));
  if (!news) return null;
  const { goal, achievements } = news;
  const entries = news.items.length + news.archetypes.length;
  const target = goal ? content(`goal.${goal.id}`, { n: ambitions.goals.find(({ id }) => id === goal.id)?.target ?? 0 }) : '';
  const rows: readonly (readonly [icon: IconName, text: string])[] = [
    ...(goal ? [['calendar', t('summary.new.goal', { goal: target })] as const] : []),
    ...(goal && goal.trophy === null ? [['coin', t('summary.new.money', { n: number(goal.money) })] as const] : []),
    ...achievements.map((id) => ['star', t('summary.new.achievement', { name: content(`achievement.${id}.name`) })] as const),
    ...(entries > 0 ? [['album', t('summary.new.album', { n: entries })] as const] : []),
  ];
  if (rows.length === 0) return null;
  return (
    <Card style={styles.card}>
      <Text variant="heading" accessibilityRole="header" testID="whats-new">
        {t('summary.new')}
      </Text>
      {rows.map(([icon, text]) => (
        <View key={text} style={styles.row} accessible>
          <Glyph shape={iconShapes[icon]} size={20} color={colors.violet} contrast="#FFFFFF" />
          <Text style={styles.grow}>{text}</Text>
        </View>
      ))}
      {goal?.trophy && (
        <View style={styles.row} accessible testID="new-trophy">
          <OfficePiece id={goal.trophy} size={48} />
          <Text variant="strong" style={styles.grow}>
            {t('summary.new.trophy', { trophy: content(`trophy.${goal.trophy}`) })}
          </Text>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 3, borderColor: colors.sun },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1 },
});
