import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { RewardOutcome } from '@/services/ads/types';
import { useGame, useTranslator } from '@/state/GameProvider';
import { rewardsAreFree } from '@/state/gameStore';

import { Button } from './Button';
import { Text } from './Text';
import { colors } from './theme';

interface RewardOfferProps {
  readonly title: string;
  readonly text: string;
  readonly onWatch: () => Promise<RewardOutcome>;
  readonly testID: string;
}

/** An optional reward, usually for watching an ad. Says plainly what happened when there is no reward. */
export function RewardOffer({ title, text, onWatch, testID }: RewardOfferProps) {
  const { t } = useTranslator();
  const free = useGame(rewardsAreFree);
  const [problem, setProblem] = useState<'dismissed' | 'unavailable' | null>(null);

  const watch = async () => {
    setProblem(null);
    const outcome = await onWatch();
    if (outcome !== 'earned') setProblem(outcome);
  };

  return (
    <View style={styles.offer}>
      <Text variant="heading" center>
        {title}
      </Text>
      <Text variant="small" center>
        {text}
      </Text>
      {!free && (
        <Text variant="small" color={colors.inkSoft} center>
          {t('offer.how')}
        </Text>
      )}
      <Button
        tone="reward"
        icon={free ? 'check' : 'play'}
        label={t(free ? 'offer.free' : 'offer.watch')}
        onPress={() => void watch()}
        testID={testID}
      />
      {problem && (
        <Text variant="small" color={colors.bad} center accessibilityLiveRegion="polite">
          {t(problem === 'dismissed' ? 'offer.dismissed' : 'offer.unavailable')}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  offer: { backgroundColor: '#FFF6DA', borderRadius: 20, borderWidth: 2, borderColor: colors.sun, padding: 14, gap: 8 },
});
