import { Redirect, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { specials } from '@/content/stories';
import { activeRules, findRule, getDay, lastDay } from '@/engine';
import { useGame, useStore, useTranslator } from '@/state/GameProvider';
import { Glyph } from '@/ui/art/Glyph';
import { iconShapes } from '@/ui/art/iconShapes';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { RuleRow } from '@/ui/RuleRow';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { TopBar } from '@/ui/TopBar';

export default function BriefingScreen() {
  const store = useStore();
  const { pack } = store;
  const { t, content } = useTranslator();
  const router = useRouter();
  const career = useGame((state) => state.career);
  const running = useGame((state) => state.shift !== null);
  useEffect(() => store.prepareAds(), [store]);
  if (running) return <Redirect href="/desk" />;

  const { day } = career;
  const { newRule } = getDay(pack, day);
  const known = activeRules(pack, day).filter((ruleId) => ruleId !== newRule);
  const textDay = day <= lastDay(pack) ? day : 'more';
  const mail = getDay(pack, day - 1).fixed.flatMap(({ story }) => {
    const good = career.stories[story];
    return good !== undefined && specials.some(({ id }) => id === story) ? [{ story, good }] : [];
  });

  return (
    <Screen
      testID="briefing"
      header={<TopBar title={t('briefing.day', { day })} onBack={() => router.dismissTo('/')} />}
      footer={<Button label={t('briefing.start')} icon="bag" onPress={store.beginShift} testID="start-shift" />}
    >
      <Card style={styles.memo}>
        <Text variant="heading" color="#FFFFFF">
          {content(`day.${textDay}.title`)}
        </Text>
        <Text color="#FFFFFF">{content(`day.${textDay}.memo`)}</Text>
      </Card>

      {mail.map(({ story, good }) => (
        <Card key={story}>
          <View style={styles.head}>
            <Glyph shape={iconShapes.mail} size={20} color={colors.violet} contrast="#FFFFFF" />
            <Text variant="label" color={colors.violet}>
              {t('briefing.mail')}
            </Text>
          </View>
          <Text variant="strong">{content(`story.${story}.title`)}</Text>
          <Text variant="small" testID="mail">
            {content(`story.${story}.${good ? 'good' : 'bad'}`)}
          </Text>
        </Card>
      ))}

      {newRule && (
        <Card style={styles.fresh}>
          <View style={styles.badge}>
            <Text variant="label">{t('briefing.new')}</Text>
          </View>
          <RuleRow rule={findRule(pack, newRule)} />
        </Card>
      )}

      {known.length > 0 && (
        <Card style={styles.known}>
          <Text variant="label" color={colors.violet}>
            {t('briefing.rules')}
          </Text>
          {known.map((ruleId) => (
            <RuleRow key={ruleId} rule={findRule(pack, ruleId)} />
          ))}
        </Card>
      )}

      <Card>
        {known.length > 0 && <Text variant="small">{t('briefing.order')}</Text>}
        <Text variant="small">{t('briefing.innocent')}</Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  memo: { backgroundColor: colors.violet },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fresh: { borderWidth: 3, borderColor: colors.sun },
  badge: { alignSelf: 'flex-start', backgroundColor: colors.sun, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  known: { gap: 12 },
});
