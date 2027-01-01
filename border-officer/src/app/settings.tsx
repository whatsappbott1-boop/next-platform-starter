import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { languages } from '@/i18n';
import { useGame, usePack, useStore, useTranslator } from '@/state/GameProvider';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Columns } from '@/ui/Columns';
import { Dialog } from '@/ui/Dialog';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { colors, TOUCH } from '@/ui/theme';
import { TopBar } from '@/ui/TopBar';

interface ToggleProps {
  readonly label: string;
  readonly text?: string;
  readonly value: boolean;
  readonly onChange: (value: boolean) => void;
  readonly testID: string;
}

function Toggle({ label, text, value, onChange, testID }: ToggleProps) {
  const { t } = useTranslator();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={text ? `${label}. ${text}` : label}
      accessibilityState={{ checked: value }}
      aria-checked={value}
      onPress={() => onChange(!value)}
      style={styles.toggle}
      testID={testID}
    >
      <View style={styles.grow}>
        <Text variant="strong">{label}</Text>
        {text && (
          <Text variant="small" color={colors.inkSoft}>
            {text}
          </Text>
        )}
      </View>
      <View style={[styles.pill, value && styles.pillOn]}>
        <Text variant="label" color={value ? '#FFFFFF' : colors.ink}>
          {t(value ? 'common.on' : 'common.off')}
        </Text>
      </View>
    </Pressable>
  );
}

export default function SettingsScreen() {
  const store = useStore();
  const pack = usePack();
  const { t, content, language } = useTranslator();
  const router = useRouter();
  const settings = useGame((state) => state.settings);
  const adFree = useGame((state) => state.adFree);
  const child = useGame((state) => state.ageGroup === 'child');
  const removeAds = useGame((state) => state.removeAds);
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [hasPrivacy, setHasPrivacy] = useState(false);

  useEffect(() => {
    let mounted = true;
    void store.ads.hasPrivacyOptions().then((required) => {
      if (mounted) setHasPrivacy(required);
    });
    return () => {
      mounted = false;
    };
  }, [store]);

  const buy = async () => {
    setMessage(null);
    const outcome = await store.buyRemoveAds();
    if (outcome === 'failed') setMessage(t('settings.noads.failed'));
    if (outcome === 'pending') setMessage(t('settings.noads.pending'));
  };
  const restore = async () => {
    setMessage(null);
    if (!(await store.restorePurchases())) setMessage(t('settings.noads.nothing'));
  };

  return (
    <Screen
      testID="settings"
      header={<TopBar title={t('settings.title')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />}
    >
      <Columns
        left={
          <Card>
            <Text variant="strong">{t('settings.language')}</Text>
            <View style={styles.row} accessibilityRole="radiogroup">
              {languages.map(({ id, label }) => {
                const selected = id === language;
                return (
                  <Pressable
                    key={id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    aria-checked={selected}
                    accessibilityLabel={label}
                    onPress={() => store.changeSettings({ language: id })}
                    style={[styles.language, selected && styles.languageOn]}
                    testID={`language-${id}`}
                  >
                    <Text variant="strong" color={selected ? '#FFFFFF' : colors.ink}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text variant="strong">{t('settings.difficulty')}</Text>
            <Text variant="small" color={colors.inkSoft}>
              {t('settings.difficulty.text')}
            </Text>
            <View accessibilityRole="radiogroup" style={styles.levels}>
              {pack.difficulties.map(({ id }) => {
                const selected = id === settings.difficulty;
                return (
                  <Pressable
                    key={id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    aria-checked={selected}
                    accessibilityLabel={`${content(`difficulty.${id}.name`)}. ${content(`difficulty.${id}.text`)}`}
                    onPress={() => store.changeSettings({ difficulty: id })}
                    style={[styles.level, selected && styles.levelOn]}
                    testID={`difficulty-${id}`}
                  >
                    <Text variant="strong">{content(`difficulty.${id}.name`)}</Text>
                    <Text variant="small" color={colors.inkSoft}>
                      {content(`difficulty.${id}.text`)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Toggle label={t('settings.sound')} value={settings.sound} onChange={(sound) => store.changeSettings({ sound })} testID="toggle-sound" />
            <Toggle label={t('settings.voices')} value={settings.voices} onChange={(voices) => store.changeSettings({ voices })} testID="toggle-voices" />
            <Toggle label={t('settings.music')} value={settings.music} onChange={(music) => store.changeSettings({ music })} testID="toggle-music" />
            <Toggle label={t('settings.haptics')} value={settings.haptics} onChange={(haptics) => store.changeSettings({ haptics })} testID="toggle-haptics" />
            <Toggle
              label={t('settings.timer')}
              text={t('settings.timer.text')}
              value={settings.timer}
              onChange={(timer) => store.changeSettings({ timer })}
              testID="toggle-timer"
            />
          </Card>
        }
        right={
          <>
            {!child && (
              <Card>
                <Text variant="strong">{t('settings.ads')}</Text>
                <Text variant="small" color={colors.inkSoft}>
                  {t('settings.ads.text')}
                </Text>
                {hasPrivacy && (
                  <Button tone="secondary" label={t('settings.ads.privacy')} onPress={() => void store.ads.openPrivacyOptions()} testID="ad-privacy" />
                )}
                {adFree && (
                  <Text variant="strong" color={colors.good} testID="ad-free">
                    {t('settings.noads.owned')}
                  </Text>
                )}
                {!adFree && removeAds && (
                  <View style={styles.shop}>
                    <Text variant="strong">{t('settings.noads')}</Text>
                    <Text variant="small" color={colors.inkSoft}>
                      {t('settings.noads.text')}
                    </Text>
                    <Button label={t('settings.noads.buy', { price: removeAds.price })} onPress={() => void buy()} testID="buy-remove-ads" />
                    <Button tone="secondary" label={t('settings.noads.restore')} onPress={() => void restore()} testID="restore" />
                    {message && (
                      <Text variant="small" center accessibilityLiveRegion="polite">
                        {message}
                      </Text>
                    )}
                  </View>
                )}
              </Card>
            )}
            <Card>
              <Text variant="small" color={colors.inkSoft}>
                {t('settings.offline')}
              </Text>
              <Button tone="secondary" label={t('settings.privacy')} onPress={() => router.push('/privacy')} testID="privacy-policy" />
              <Button tone="danger" label={t('settings.reset')} onPress={() => setAsking(true)} testID="reset" />
            </Card>
          </>
        }
      />

      {asking && (
        <Dialog title={t('settings.reset.title')} text={t('settings.reset.text')} onClose={() => setAsking(false)}>
          <Button
            tone="danger"
            label={t('settings.reset.confirm')}
            onPress={() => {
              store.resetCareer();
              setAsking(false);
              router.dismissTo('/');
            }}
            testID="reset-confirm"
          />
          <Button tone="secondary" label={t('common.cancel')} onPress={() => setAsking(false)} testID="reset-cancel" />
        </Dialog>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  levels: { gap: 8 },
  level: { minHeight: TOUCH, borderRadius: 14, borderWidth: 2, borderColor: colors.line, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  levelOn: { borderColor: colors.violet, backgroundColor: colors.paperTint },
  grow: { flex: 1 },
  language: { flexGrow: 1, flexBasis: '40%', minHeight: TOUCH, borderRadius: 14, borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  languageOn: { backgroundColor: colors.violet, borderColor: colors.violet },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: TOUCH + 4, borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 6 },
  pill: { minWidth: 64, height: 32, borderRadius: 16, backgroundColor: colors.line, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  pillOn: { backgroundColor: colors.violet },
  shop: { gap: 8, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 },
});
