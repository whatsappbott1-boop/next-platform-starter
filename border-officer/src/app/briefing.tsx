import { Redirect, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { isLesson } from '@/content/stories';
import { activeRules, findRule, getDay, lastDay } from '@/engine';
import { useFeedback, useGame, usePack, useStore, useTranslator } from '@/state/GameProvider';
import { mustAskAge } from '@/state/gameStore';
import { AgeGate } from '@/ui/AgeGate';
import { Glyph } from '@/ui/art/Glyph';
import { iconShapes } from '@/ui/art/iconShapes';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { CircularNote } from '@/ui/CircularNote';
import { Columns } from '@/ui/Columns';
import { RuleRow } from '@/ui/RuleRow';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { TopBar } from '@/ui/TopBar';

export default function BriefingScreen() {
  const store = useStore();
  const pack = usePack();
  const { t, content } = useTranslator();
  const router = useRouter();
  const career = useGame((state) => state.career);
  const running = useGame((state) => state.shift?.mode === 'career');
  const askAge = useGame(mustAskAge);
  const feedback = useFeedback();
  useEffect(() => store.prepareAds(), [store]);
  if (askAge) return <AgeGate />;
  if (running) return <Redirect href="/desk" />;

  const { day } = career;
  const { newRule } = getDay(pack, day);
  const known = activeRules(pack, day).filter((ruleId) => ruleId !== newRule);
  const memo = day <= lastDay(pack) || day === pack.finale?.day;
  const news = pack.news.filter((entry) => entry.day === day);
  const mail = [
    ...getDay(pack, day - 1).fixed.flatMap(({ story }) => {
      const good = career.stories[story];
      return good !== undefined && !isLesson(story) ? [{ title: `story.${story}.title`, text: `story.${story}.${good ? 'good' : 'bad'}` }] : [];
    }),
    ...pack.orders.list.flatMap((order) => {
      const done = order.day === day - 1 && career.orders[order.id];
      return done ? [{ title: 'desk.order', text: `order.${order.id}.${done}` }] : [];
    }),
  ];

  return (
    <Screen
      testID="briefing"
      header={<TopBar title={t('briefing.day', { day })} onBack={() => router.dismissTo('/')} />}
      footer={<Button label={t('briefing.start')} icon="bag" onPress={() => {
            feedback('chime');
            store.beginShift();
          }} testID="start-shift" />}
    >
      <Columns
        left={
          <>
            {memo ? (
              <Card style={styles.memo}>
                <Text variant="heading" color="#FFFFFF">
                  {content(`day.${day}.title`)}
                </Text>
                <Text color="#FFFFFF">{content(`day.${day}.memo`)}</Text>
              </Card>
            ) : (
              <CircularNote day={day} />
            )}

            {news.map(({ id }) => (
              <Card key={id} style={styles.fresh}>
                <View style={styles.head}>
                  <Glyph shape={iconShapes.star} size={20} color={colors.violet} contrast="#FFFFFF" />
                  <Text variant="strong" style={styles.grow}>
                    {content(`news.${id}.title`)}
                  </Text>
                </View>
                <Text variant="small" testID={`news-${id}`}>
                  {content(`news.${id}.text`)}
                </Text>
              </Card>
            ))}

            {mail.map(({ title, text }) => (
              <Card key={text}>
                <View style={styles.head}>
                  <Glyph shape={iconShapes.mail} size={20} color={colors.violet} contrast="#FFFFFF" />
                  <Text variant="label" color={colors.violet}>
                    {t('briefing.mail')}
                  </Text>
                </View>
                <Text variant="strong">{content(title)}</Text>
                <Text variant="small" testID="mail">
                  {content(text)}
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
          </>
        }
        right={
          <>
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
          </>
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  memo: { backgroundColor: colors.violet },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
  fresh: { borderWidth: 3, borderColor: colors.sun },
  badge: { alignSelf: 'flex-start', backgroundColor: colors.sun, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  known: { gap: 12 },
});
