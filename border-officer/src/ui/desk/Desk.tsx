import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { canTakeHint, currentCase, currentStep, hintRule, offersEnabled, type Line, type ShiftState } from '@/engine';
import { useBuzz, useGame, useStore, useTranslator } from '@/state/GameProvider';

import { Button, IconButton } from '../Button';
import { Dialog } from '../Dialog';
import { RewardOffer } from '../RewardOffer';
import { Screen } from '../Screen';
import { Reputation } from '../Status';
import { Text } from '../Text';
import { colors } from '../theme';
import { useBack } from '../useBack';
import { BagPanel } from './BagPanel';
import { BonusTimer } from './BonusTimer';
import { DecisionBar } from './DecisionBar';
import { DocsPanel } from './DocsPanel';
import { GuideBanner } from './GuideBanner';
import { guideTarget, type DeskTab } from './guideTarget';
import { HighlightContext } from './Highlight';
import { RulesPanel } from './RulesPanel';
import { ShiftProgress } from './ShiftProgress';
import { TabBar } from './TabBar';
import { TalkPanel } from './TalkPanel';
import { TravelerStage } from './TravelerStage';
import { useStopwatch } from './useStopwatch';

/** The inspection desk for one traveler. Everything the player has found out lives and ends here. */
export function Desk({ shift }: { readonly shift: ShiftState }) {
  const store = useStore();
  const { pack } = store;
  const { t, content } = useTranslator();
  const buzz = useBuzz();
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const person = currentCase(shift);

  const timed = useGame((state) => state.settings.timer);
  const busy = useGame((state) => state.adBusy);
  const guide = useGame((state) => (state.career.guideDone || state.shift?.day !== 1 ? null : state.guide));
  const step = guide && currentStep(pack, shift.index, guide);

  const [tab, setTab] = useState<DeskTab>('docs');
  const [line, setLine] = useState<Line>(person.greeting);
  const [asked, setAsked] = useState<ReadonlySet<string>>(new Set());
  const [identified, setIdentified] = useState<ReadonlySet<string>>(new Set());
  const [sniffed, setSniffed] = useState<readonly string[] | null>(null);
  const [dialog, setDialog] = useState<'pause' | 'hint' | null>(null);
  const stopwatch = useStopwatch(dialog === null && !busy);
  useBack(() => setDialog((open) => (open ? null : 'pause')));

  const hinted = shift.hintedCases.includes(shift.index);
  const hintFor = hintRule(pack, person);

  const panel = () => {
    switch (tab) {
      case 'docs':
        return <DocsPanel person={person} />;
      case 'bag':
        return (
          <BagPanel
            shift={shift}
            items={person.evidence.items}
            identified={identified}
            onIdentify={(itemId) => {
              setIdentified((known) => new Set(known).add(itemId));
              store.guideEvent(`item:${itemId}`);
            }}
            sniffed={sniffed}
            onSniff={setSniffed}
          />
        );
      case 'talk':
        return (
          <TalkPanel
            person={person}
            asked={asked}
            onAsk={(questionId) => {
              const answer = person.answers[questionId];
              if (answer) setLine(answer);
              setAsked((known) => new Set(known).add(questionId));
              store.guideEvent(`ask:${questionId}`);
            }}
          />
        );
      case 'rules':
        return <RulesPanel day={shift.day} />;
    }
  };

  return (
    <HighlightContext value={step ? guideTarget(step, tab) : null}>
      <Screen scroll={false} testID="desk">
        <View style={styles.header}>
          <IconButton icon="pause" label={t('desk.pause')} onPress={() => setDialog('pause')} testID="pause" />
          <ShiftProgress shift={shift} />
          <Reputation value={shift.reputation} max={pack.economy.maxReputation} compact={width < 400} />
          {offersEnabled(pack, shift.day) && (
            <IconButton icon="bulb" label={t('desk.hint')} onPress={() => setDialog('hint')} face={colors.sun} testID="hint" />
          )}
        </View>
        {timed && <BonusTimer stopwatch={stopwatch} />}

        <TravelerStage person={person} line={line} size={height < 620 ? 92 : height < 740 ? 116 : height < 860 ? 150 : 190} />

        <TabBar
          active={tab}
          onSelect={(next) => {
            setTab(next);
            store.guideEvent(`tab:${next}`);
          }}
        />
        <View style={styles.sheet}>
          <ScrollView key={tab} contentContainerStyle={styles.panel} testID={`panel-${tab}`}>
            {panel()}
          </ScrollView>
        </View>

        <View style={styles.decisions}>
          {step && <GuideBanner stepId={step.id} />}
          <DecisionBar
            day={shift.day}
            onDecide={(decision) => {
              buzz('tap');
              store.guideEvent(`decide:${decision}`);
              store.decide(decision, Math.round(stopwatch.read()));
            }}
          />
        </View>
      </Screen>

      {dialog === 'pause' && (
        <Dialog title={t('desk.pause.title')} text={t('desk.pause.text')} onClose={() => setDialog(null)} testID="pause-dialog">
          <Button label={t('desk.pause.resume')} onPress={() => setDialog(null)} testID="resume" />
          <Button tone="secondary" label={t('desk.pause.quit')} onPress={() => router.dismissTo('/')} testID="quit" />
        </Dialog>
      )}
      {dialog === 'hint' && (
        <Dialog title={t('desk.hint')} onClose={() => setDialog(null)} testID="hint-dialog">
          {canTakeHint(pack, shift) ? (
            <RewardOffer title={t('offer.hint.title')} text={t('offer.hint.text')} onWatch={store.watchForHint} testID="watch-hint" />
          ) : (
            hinted && (
              <Text center testID="hint-text">
                {hintFor ? content(`rule.${hintFor}.hint`) : t('desk.hint.clean')}
              </Text>
            )
          )}
          <Button tone="secondary" label={t(hinted ? 'common.close' : 'offer.no')} onPress={() => setDialog(null)} testID="close-hint" />
        </Dialog>
      )}
    </HighlightContext>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingTop: 4, paddingBottom: 6 },
  sheet: { flex: 1, backgroundColor: colors.paper },
  panel: { padding: 12 },
  decisions: { backgroundColor: '#D8D0FA', paddingTop: 2 },
});
