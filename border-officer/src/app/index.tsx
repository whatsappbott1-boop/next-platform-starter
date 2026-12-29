import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { isCareerComplete } from '@/engine';
import { useGame, useStore, useTranslator } from '@/state/GameProvider';
import { Glyph } from '@/ui/art/Glyph';
import { iconShapes } from '@/ui/art/iconShapes';
import { Traveler } from '@/ui/art/Traveler';
import { Button, ButtonRow } from '@/ui/Button';
import { MyOffice } from '@/ui/MyOffice';
import { Screen } from '@/ui/Screen';
import { Money, Reputation } from '@/ui/Status';
import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { useSouvenirs } from '@/ui/useSouvenirs';

/** Three regulars of the arrivals hall. */
const queue = [
  { seed: 0x21a4, look: { outfit: 'gown', prop: 'star' }, mood: 0 },
  { seed: 0x5313, look: { outfit: 'trench', prop: 'moustache' }, mood: 3 },
  { seed: 0x1c62, look: { outfit: 'cape', prop: 'tophat' }, mood: 1 },
] as const;

export default function MenuScreen() {
  const { pack } = useStore();
  const { t } = useTranslator();
  const router = useRouter();
  const career = useGame((state) => state.career);
  const shift = useGame((state) => state.shift);
  const hasOffice = [...career.decorations, ...useSouvenirs().filter(({ earned }) => earned)].length > 0;

  const label = shift
    ? t('menu.resume')
    : isCareerComplete(pack, career)
      ? t('menu.overtime')
      : career.totals.shifts === 0
        ? t('menu.start')
        : t('menu.continue', { day: career.day });

  return (
    <Screen
      testID="menu"
      footer={
        <>
          <Button
            label={label}
            icon="plane"
            note={shift ? `${t('briefing.day', { day: shift.day })} · ${t('desk.progress', { n: shift.index + 1, total: shift.cases.length })}` : undefined}
            onPress={() => router.push(shift ? '/desk' : '/briefing')}
            testID="play"
          />
          <ButtonRow>
            <Button small tone="secondary" icon="up" label={t('menu.upgrades')} onPress={() => router.push('/upgrades')} style={styles.half} testID="menu-upgrades" />
            <Button small tone="secondary" icon="gear" label={t('menu.settings')} onPress={() => router.push('/settings')} style={styles.half} testID="menu-settings" />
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
                  <Traveler {...person} size={112} />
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
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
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
