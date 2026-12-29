import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { nextUpgradeCost, upgradeLevel, type UpgradeDef } from '@/engine';
import { useFeedback, useGame, usePack, useStore, useTranslator } from '@/state/GameProvider';
import { Glyph } from '@/ui/art/Glyph';
import { iconShapes, type IconName } from '@/ui/art/iconShapes';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { OfficeShop } from '@/ui/OfficeShop';
import { Screen } from '@/ui/Screen';
import { Money } from '@/ui/Status';
import { Tabs } from '@/ui/Tabs';
import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { TopBar } from '@/ui/TopBar';
import { useWide } from '@/ui/useWide';

const icons: Readonly<Record<string, IconName>> = { xray: 'bag', scanner: 'docs', dog: 'paw' };

export default function UpgradesScreen() {
  const store = useStore();
  const pack = usePack();
  const { t, content, number } = useTranslator();
  const router = useRouter();
  const feedback = useFeedback();
  const career = useGame((state) => state.career);
  const wide = useWide();
  const [part, setPart] = useState<'gear' | 'office'>('gear');
  /** The rule that the next level would check, if it only starts on a later day. */
  const isEarly = (levels: UpgradeDef['levels'], owned: number) => {
    const has = levels[owned - 1]?.effect.checks ?? [];
    const added = levels[owned]?.effect.checks?.find((rule) => !has.includes(rule));
    return added !== undefined && !pack.days.slice(0, career.day).some(({ newRule }) => newRule === added);
  };

  return (
    <Screen
      testID="upgrades"
      header={
        <TopBar title={t('upgrades.title')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      }
    >
      <View style={styles.wallet}>
        <Money amount={career.money} />
      </View>
      <Tabs
        tabs={[
          { id: 'gear', label: t('upgrades.tab.gear') },
          { id: 'office', label: t('upgrades.tab.office') },
        ]}
        active={part}
        onSelect={setPart}
      />
      {part === 'office' ? (
        <OfficeShop />
      ) : (
        <>
          <Text variant="small" center>
            {t('upgrades.note')}
          </Text>
          <View style={[styles.cards, wide && styles.wideCards]}>
            {pack.upgrades.map(({ id, levels }) => {
              const owned = upgradeLevel(career, id);
              const cost = nextUpgradeCost(pack, career, id);
              const missing = cost === null ? 0 : Math.max(0, cost - career.money);
              return (
                <Card key={id} style={wide && styles.wideCard}>
                  <View style={styles.head}>
                    <View style={styles.icon}>
                      <Glyph shape={iconShapes[icons[id] ?? 'gear']} size={26} color="#FFFFFF" contrast={colors.violet} />
                    </View>
                    <View style={styles.grow}>
                      <Text variant="heading">{content(`upgrade.${id}.name`)}</Text>
                      <Text variant="small" color={colors.inkSoft}>
                        {content(`upgrade.${id}.text`)}
                      </Text>
                    </View>
                  </View>
                  <View accessible accessibilityLabel={t('upgrades.level', { n: owned, max: levels.length })} testID={`level-${id}`}>
                    <Text variant="label" color={colors.violet}>
                      {t('upgrades.level', { n: owned, max: levels.length })}
                    </Text>
                  </View>
                  {levels.map((level, index) => {
                    const reached = index < owned;
                    return (
                      <View key={level.cost} style={styles.level}>
                        <View style={[styles.dot, reached && styles.reached]}>
                          {reached && <Glyph shape={iconShapes.check} size={12} color="#FFFFFF" contrast="#FFFFFF" />}
                        </View>
                        <Text variant="small" color={reached ? colors.ink : colors.inkSoft} style={styles.grow}>
                          {content(`upgrade.${id}.${index + 1}`)}
                        </Text>
                      </View>
                    );
                  })}
                  {isEarly(levels, owned) && (
                    <Text variant="small" color={colors.violet}>
                      {t('upgrades.early')}
                    </Text>
                  )}
                  {cost === null ? (
                    <Text variant="strong" color={colors.good} center>
                      {t('upgrades.max')}
                    </Text>
                  ) : (
                    <Button
                      tone={missing > 0 ? 'secondary' : 'primary'}
                      label={t('upgrades.buy', { n: number(cost) })}
                      note={missing > 0 ? t('upgrades.short', { n: number(missing) }) : undefined}
                      disabled={missing > 0}
                      onPress={() => {
                        feedback('coin');
                        store.buy(id);
                      }}
                      testID={`buy-${id}`}
                    />
                  )}
                </Card>
              );
            })}
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  wallet: { alignItems: 'center', gap: 8 },
  cards: { gap: 14 },
  wideCards: { flexDirection: 'row' },
  wideCard: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 46, height: 46, borderRadius: 14, backgroundColor: colors.violet, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
  level: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  reached: { backgroundColor: '#1FAF82', borderColor: '#1FAF82' },
});
