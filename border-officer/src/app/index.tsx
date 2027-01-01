import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { airports } from '@/content/airports';
import { ambitions } from '@/content/ambitions';
import { goalProgress, isCareerComplete } from '@/engine';
import { useGame, usePack, useStore, useTranslator } from '@/state/GameProvider';
import { dailyStatus, isAirportOpen, isDailyOpen, unfinished } from '@/state/gameStore';
import { Glyph } from '@/ui/art/Glyph';
import { iconShapes } from '@/ui/art/iconShapes';
import { Traveler } from '@/ui/art/Traveler';
import { Button, ButtonRow, IconButton } from '@/ui/Button';
import { MyOffice } from '@/ui/MyOffice';
import { Screen } from '@/ui/Screen';
import { Money, Reputation } from '@/ui/Status';
import { Text } from '@/ui/Text';
import { colors, TOUCH } from '@/ui/theme';
import { useSouvenirs } from '@/ui/useSouvenirs';

/** Three regulars of the arrivals hall. */
const queue = [
  { seed: 0x21a4, look: { outfit: 'gown', prop: 'star' }, mood: 0 },
  { seed: 0x5313, look: { outfit: 'trench', prop: 'moustache' }, mood: 3 },
  { seed: 0x1c62, look: { outfit: 'cape', prop: 'tophat' }, mood: 1 },
] as const;

export default function MenuScreen() {
  const pack = usePack();
  const store = useStore();
  const { t, content } = useTranslator();
  const router = useRouter();
  const career = useGame((state) => state.career);
  const running = useGame((state) => unfinished(state, 'career'));
  const dailyOpen = useGame(isDailyOpen);
  const daily = useGame(dailyStatus);
  const today = useGame((state) => state.profile.daily?.summary);
  const profile = useGame((state) => state.profile);
  const goal = goalProgress(profile, ambitions);
  const travels = useGame((state) => airports.filter(({ id }) => isAirportOpen(state, id)).length > 1);
  // The day may have changed while the game was open.
  useFocusEffect(useCallback(() => store.refreshDay(), [store]));
  const hasOffice = [...career.decorations, ...career.paints, ...useSouvenirs().filter(({ earned }) => earned)].length > 0;

  const label = running
    ? t('menu.resume')
    : isCareerComplete(pack, career)
      ? t('menu.overtime')
      : career.totals.shifts === 0
        ? t('menu.start')
        : t('menu.continue', { day: career.day });

  return (
    <Screen
      testID="menu"
      header={
        <View style={styles.header}>
          {travels ? <IconButton icon="globe" label={t('menu.airports')} onPress={() => router.push('/airports')} testID="menu-airports" /> : <View />}
          <IconButton icon="gear" label={t('menu.settings')} onPress={() => router.push('/settings')} testID="menu-settings" />
        </View>
      }
      footer={
        <>
          <Button
            label={label}
            icon="plane"
            note={running ? `${t('briefing.day', { day: running.day })} · ${t('desk.progress', { n: running.index + 1, total: running.cases.length })}` : undefined}
            onPress={() => {
              if (running) store.beginShift();
              router.push(running ? '/desk' : '/briefing');
            }}
            testID="play"
          />
          {dailyOpen && (
            <Button
              small
              tone={daily === 'done' ? 'secondary' : 'reward'}
              icon="calendar"
              label={t('menu.daily')}
              note={daily === 'done' ? t('menu.daily.done', { n: today?.correct ?? 0, total: today?.total ?? 0 }) : t(`menu.daily.${daily}`)}
              onPress={() => {
                if (daily === 'running') store.beginDaily();
                router.push(daily === 'running' ? '/desk' : '/daily');
              }}
              testID="menu-daily"
            />
          )}
          <ButtonRow>
            <Button small tone="secondary" icon="up" label={t('menu.upgrades')} onPress={() => router.push('/upgrades')} style={styles.half} testID="menu-upgrades" />
            <Button small tone="secondary" icon="album" label={t('menu.album')} onPress={() => router.push('/album')} style={styles.half} testID="menu-album" />
          </ButtonRow>
        </>
      }
    >
      <View style={styles.hero}>
        <View style={styles.sign}>
          <Glyph shape={iconShapes.plane} size={16} color={colors.ink} contrast={colors.sun} />
          <Text variant="label">{t('app.airport')}</Text>
        </View>
        <Text variant="hero" center accessibilityRole="header" adjustsFontSizeToFit numberOfLines={2}>
          {t('app.title')}
        </Text>
        <Text variant="heading" color={colors.violetDark} center>
          {t('app.tagline')}
        </Text>
        {hasOffice ? (
          <View style={styles.office}>
            <MyOffice />
          </View>
        ) : (
          <View style={styles.hall}>
            <View style={styles.queue}>
              {queue.map((person) => (
                <View key={person.seed} style={styles.person}>
                  <Traveler {...person} size={112} alive />
                </View>
              ))}
            </View>
            <View style={styles.counter} />
          </View>
        )}
        {career.totals.shifts > 0 && (
          <View style={styles.status}>
            <Money amount={career.money} />
            <Reputation value={career.reputation} max={pack.economy.maxReputation} />
          </View>
        )}
        {goal && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('album.goal')}: ${content(`goal.${goal.goal.id}`, { n: goal.goal.target })}`}
            onPress={() => router.push({ pathname: '/album', params: { part: 'awards' } })}
            style={styles.goal}
            testID="menu-goal"
          >
            <Glyph shape={iconShapes[goal.done ? 'check' : 'star']} size={18} color={goal.done ? colors.good : colors.violet} contrast="#FFFFFF" />
            <Text variant="small" style={styles.shrink}>
              {content(`goal.${goal.goal.id}`, { n: goal.goal.target })}
            </Text>
            <Text variant="strong" color={goal.done ? colors.good : colors.violet}>
              {t('album.count', { n: goal.done ? goal.goal.target : goal.value, total: goal.goal.target })}
            </Text>
          </Pressable>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8 },
  goal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: TOUCH,
    maxWidth: 480,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  shrink: { flexShrink: 1 },
  half: { flexGrow: 1 },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  sign: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.sun,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  office: { alignSelf: 'stretch', maxWidth: 480, width: '100%', marginHorizontal: 'auto', marginTop: 6 },
  hall: { alignSelf: 'center', width: '100%', maxWidth: 520 },
  queue: { flexDirection: 'row', justifyContent: 'center', alignSelf: 'stretch', marginTop: 10 },
  person: { marginHorizontal: -9 },
  counter: { alignSelf: 'stretch', height: 16, marginTop: -2, borderRadius: 8, backgroundColor: colors.violet, borderBottomWidth: 5, borderBottomColor: colors.violetDark },
  status: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 6 },
});
