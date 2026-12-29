import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { LEGAL } from '@/config/legal';
import { REMOVE_ADS_PRODUCT_ID } from '@/config/shop';
import { partsInUse, policyFor } from '@/content/privacy';
import { useTranslator } from '@/state/GameProvider';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { TopBar } from '@/ui/TopBar';

/** The whole policy inside the game: it can be read offline and never leads out of the app. */
export default function PrivacyScreen() {
  const { language } = useTranslator();
  const router = useRouter();
  const policy = policyFor(language, partsInUse(LEGAL.contact, REMOVE_ADS_PRODUCT_ID));
  const details = [
    [policy.developer, LEGAL.developer],
    [policy.contact, LEGAL.contact],
    [policy.updated, LEGAL.updated],
  ] as const;
  return (
    <Screen
      testID="privacy"
      header={<TopBar title={policy.title} onBack={() => (router.canGoBack() ? router.back() : router.replace('/settings'))} />}
    >
      <Card style={styles.card}>
        {policy.sections.map(({ title, text }) => (
          <View key={title} style={styles.section}>
            <Text variant="heading" accessibilityRole="header">
              {title}
            </Text>
            {text.map((paragraph) => (
              <Text key={paragraph}>{paragraph}</Text>
            ))}
          </View>
        ))}
        {details.map(([label, value]) => (
          <Text key={label} variant="small" color={colors.inkSoft} selectable>
            {`${label}: ${value || policy.missing}`}
          </Text>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({ card: { gap: 16, width: '100%', maxWidth: 680, alignSelf: 'center' }, section: { gap: 6 } });
