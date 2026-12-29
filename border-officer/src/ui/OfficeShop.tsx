import { StyleSheet, View } from 'react-native';

import { useFeedback, useGame, useStore, useTranslator } from '@/state/GameProvider';

import { Glyph } from './art/Glyph';
import { iconShapes } from './art/iconShapes';
import { OfficePiece } from './art/Office';
import { Button } from './Button';
import { Card } from './Card';
import { Columns } from './Columns';
import { MyOffice } from './MyOffice';
import { Text } from './Text';
import { colors } from './theme';
import { useSouvenirs } from './useSouvenirs';

/** Decorations for money, souvenirs for good judgement. Neither changes how the game plays. */
export function OfficeShop() {
  const store = useStore();
  const { t, content, number } = useTranslator();
  const feedback = useFeedback();
  const { money, decorations } = useGame((state) => state.career);
  const souvenirs = useSouvenirs();

  return (
    <Columns
      left={
        <>
          <MyOffice />
          <Card>
            <Text variant="heading" accessibilityRole="header">
              {t('office.souvenirs')}
            </Text>
            <Text variant="small" color={colors.inkSoft}>
              {t('office.souvenirs.text')}
            </Text>
            {souvenirs.map(({ id, earned }) => (
              <View key={id} style={styles.row} accessible testID={`souvenir-${id}`}>
                <View style={styles.picture}>
                  {earned ? <OfficePiece id={id} size={40} /> : <Glyph shape={iconShapes.lock} size={18} color={colors.inkSoft} contrast={colors.paperTint} />}
                </View>
                <Text style={styles.grow} color={earned ? colors.ink : colors.inkSoft}>
                  {earned ? content(`souvenir.${id}`) : t('office.souvenirs.missing')}
                </Text>
              </View>
            ))}
          </Card>
        </>
      }
      right={
        <Card style={styles.shop}>
          <Text variant="small" color={colors.inkSoft}>
            {t('office.note')}
          </Text>
          {store.pack.decorations.map(({ id, cost }) => {
            const owned = decorations.includes(id);
            const missing = Math.max(0, cost - money);
            return (
              <View key={id} style={styles.piece}>
                <View style={styles.row}>
                  <View style={styles.picture}>
                    <OfficePiece id={id} size={48} />
                  </View>
                  <View style={styles.grow}>
                    <Text variant="strong">{content(`decor.${id}.name`)}</Text>
                    <Text variant="small" color={colors.inkSoft}>
                      {content(`decor.${id}.text`)}
                    </Text>
                  </View>
                </View>
                {owned ? (
                  <Text variant="strong" color={colors.good} testID={`owned-${id}`}>
                    {t('office.owned')}
                  </Text>
                ) : (
                  <Button
                    small
                    tone={missing > 0 ? 'secondary' : 'primary'}
                    label={t('upgrades.buy', { n: number(cost) })}
                    note={missing > 0 ? t('upgrades.short', { n: number(missing) }) : undefined}
                    disabled={missing > 0}
                    onPress={() => {
                      feedback('coin');
                      store.decorate(id);
                    }}
                    testID={`decorate-${id}`}
                  />
                )}
              </View>
            );
          })}
        </Card>
      }
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  picture: { width: 56, height: 56, borderRadius: 14, backgroundColor: colors.paperTint, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
  shop: { gap: 16 },
  piece: { gap: 8 },
});
