import { Pressable, StyleSheet, View } from 'react-native';

import { useFeedback, useGame, usePack, useStore, useTranslator } from '@/state/GameProvider';

import { Glyph } from './art/Glyph';
import { iconShapes } from './art/iconShapes';
import { OfficePiece } from './art/Office';
import { Button } from './Button';
import { Card } from './Card';
import { Columns } from './Columns';
import { MyOffice } from './MyOffice';
import { Text } from './Text';
import { colors, TOUCH } from './theme';
import { useSouvenirs } from './useSouvenirs';

/** Decorations for money, souvenirs for good judgement. Neither changes how the game plays. */
export function OfficeShop() {
  const store = useStore();
  const pack = usePack();
  const { t, content, number } = useTranslator();
  const feedback = useFeedback();
  const { money, decorations, paints, wall, floor } = useGame((state) => state.career);
  const trophies = useGame((state) => state.profile.trophies);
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
          {trophies.length > 0 && (
            <Card>
              <Text variant="heading" accessibilityRole="header">
                {t('office.trophies')}
              </Text>
              <Text variant="small" color={colors.inkSoft}>
                {t('office.trophies.text')}
              </Text>
              {trophies.map((id) => (
                <View key={id} style={styles.row} accessible testID={`trophy-${id}`}>
                  <View style={styles.picture}>
                    <OfficePiece id={id} size={44} />
                  </View>
                  <Text style={styles.grow}>{content(`trophy.${id}`)}</Text>
                </View>
              ))}
            </Card>
          )}
        </>
      }
      right={
        <>
          <Card>
            <Text variant="heading" accessibilityRole="header">
              {t('office.paint')}
            </Text>
            {(['wall', 'floor'] as const).map((part) => (
              <View key={part} style={styles.part}>
                <Text variant="label" color={colors.violet}>
                  {t(`office.paint.${part}`)}
                </Text>
                {pack.paints
                  .filter((paint) => paint.part === part)
                  .map(({ id, color, cost }) => {
                    const used = id === wall || id === floor;
                    const owned = cost === 0 || paints.includes(id);
                    const missing = owned ? 0 : Math.max(0, cost - money);
                    return (
                      <Pressable
                        key={id}
                        accessibilityRole="button"
                        accessibilityState={{ selected: used, disabled: used || missing > 0 }}
                        disabled={used || missing > 0}
                        onPress={() => {
                          feedback(owned ? 'tap' : 'coin');
                          store.paint(id);
                        }}
                        style={[styles.paint, used && styles.used]}
                        testID={`paint-${id}`}
                      >
                        <View style={[styles.can, { backgroundColor: color }]} />
                        <Text variant="strong" style={styles.grow}>
                          {content(`paint.${id}`)}
                        </Text>
                        <Text variant="small" color={used ? colors.good : missing > 0 ? colors.inkSoft : colors.violet}>
                          {used
                            ? t('office.paint.on')
                            : owned
                              ? t('office.paint.use')
                              : missing > 0
                                ? t('upgrades.short', { n: number(missing) })
                                : t('upgrades.buy', { n: number(cost) })}
                        </Text>
                      </Pressable>
                    );
                  })}
              </View>
            ))}
          </Card>
          <Card style={styles.shop}>
            <Text variant="small" color={colors.inkSoft}>
              {t('office.note')}
            </Text>
            {pack.decorations.map(({ id, cost }) => {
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
        </>
      }
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  picture: { width: 56, height: 56, borderRadius: 14, backgroundColor: colors.paperTint, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
  shop: { gap: 16 },
  part: { gap: 6 },
  paint: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: TOUCH, borderRadius: 14, borderWidth: 2, borderColor: colors.line, paddingHorizontal: 10 },
  used: { borderColor: colors.violet, backgroundColor: colors.paperTint },
  can: { width: 34, height: 34, borderRadius: 10, borderWidth: 1.5, borderColor: colors.line },
  piece: { gap: 8 },
});
