import { useRouter } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  canPress,
  canTakeHint,
  chargesLeft,
  currentCase,
  currentStep,
  difficultyOf,
  hintFor,
  offersEnabled,
  pressReply,
  remarkOn,
  upgradeEffect,
  type Line,
  type ShiftState,
} from '@/engine';
import { useFeedback, useGame, usePack, useStore, useTranslator, useVoice } from '@/state/GameProvider';

import { careerAt } from '@/state/gameStore';

import { Button, IconButton } from '../Button';
import { Dialog } from '../Dialog';
import { RewardOffer } from '../RewardOffer';
import { Screen } from '../Screen';
import { Reputation } from '../Status';
import { Text } from '../Text';
import { colors } from '../theme';
import { useBack } from '../useBack';
import { useWide } from '../useWide';
import { BagPanel } from './BagPanel';
import { BonusTimer } from './BonusTimer';
import { DecisionBar } from './DecisionBar';
import { DocsPanel } from './DocsPanel';
import { GuideBanner } from './GuideBanner';
import { guideTarget, type DeskTab } from './guideTarget';
import { HighlightContext } from './Highlight';
import { EventNote, noticesFor, NoticeDialog } from './Notices';
import { RulesPanel } from './RulesPanel';
import { ShiftProgress } from './ShiftProgress';
import { TabBar } from './TabBar';
import { TalkPanel, type PressedAnswer } from './TalkPanel';
import { TravelerStage } from './TravelerStage';
import { useStopwatch } from './useStopwatch';

/** The inspection desk for one traveler. Everything the player has found out lives and ends here. */
export function Desk({ shift }: { readonly shift: ShiftState }) {
  const store = useStore();
  const pack = usePack();
  const { t, content, say } = useTranslator();
  const career = useGame((state) => careerAt(state, shift.packId) ?? state.career);
  const feedback = useFeedback();
  const voice = useVoice();
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const wide = useWide();
  const person = currentCase(shift);

  const timed = useGame((state) => state.settings.timer);
  const busy = useGame((state) => state.adBusy);
  const guide = useGame((state) => (state.career.guideDone || state.shift?.day !== 1 ? null : state.guide));
  const step = guide && currentStep(pack, shift.index, guide);

  const [tab, setTab] = useState<DeskTab>('docs');
  const [line, setLine] = useState<Line>(person.greeting);
  const [speaker, setSpeaker] = useState<string | null>(null);
  const [notices, setNotices] = useState(() => noticesFor(shift));
  const [asked, setAsked] = useState<ReadonlySet<string>>(new Set());
  const [identified, setIdentified] = useState<ReadonlySet<string>>(new Set());
  const [sniffed, setSniffed] = useState<readonly string[] | null>(null);
  const [dialog, setDialog] = useState<'pause' | 'hint' | null>(null);
  const [notice] = notices;
  const stopwatch = useStopwatch(dialog === null && !notice && !busy);
  useBack(() => setDialog((open) => (open ? null : 'pause')));

  /** `who` is the question that is being answered, or null for small talk. */
  const speak = (next: Line, who: string | null) => {
    setLine(next);
    setSpeaker(who);
    voice(who === 'companion' && person.companion ? person.companion.lookSeed : person.lookSeed, say(next));
  };
  const greet = useEffectEvent(() => voice(person.lookSeed, say(person.greeting)));
  const reading = notice !== undefined;
  useEffect(() => {
    if (!reading) greet();
  }, [reading]);

  const hinted = shift.hintedCases.includes(shift.index);
  const hint = hinted ? hintFor(pack, person) : null;
  const { hintsPerShift } = difficultyOf(pack, shift.difficulty);
  const daily = shift.mode === 'daily';
  const noXray = pack.events.list.find(({ id }) => id === person.event)?.hides.bag === true;

  const dog = upgradeEffect(pack, career, 'dog');
  const press = shift.presses.find(({ index }) => index === shift.index);
  const pressed: PressedAnswer | null = press
    ? {
        ...pressReply(pack, person, press.question),
        question: press.question,
        outcome: press.caught ? t('desk.press.caught', { n: press.money }) : t('desk.press.offended', { n: -press.reputation }),
      }
    : null;

  // How somebody feels cannot be compared with a document.
  const heard = pack.questions.filter(({ id }) => id !== pack.mood.question && asked.has(id)).flatMap(({ id }) => {
    const answer = person.answers[id];
    if (!answer) return [];
    return [{ id, text: id === 'companion' && person.companion ? `${person.companion.name}: ${say(answer)}` : say(answer) }];
  });
  const panel = (which: typeof tab) => {
    switch (which) {
      case 'docs':
        // On a phone the answers are behind another tab. Nobody should have to learn them by heart.
        return <DocsPanel person={person} scanner={upgradeEffect(pack, career, 'scanner')} answers={wide ? [] : heard} />;
      case 'bag':
        // The note above the panel says why there is nothing to see.
        return noXray ? null : (
          <BagPanel
            items={person.evidence.items}
            identified={identified}
            onIdentify={(itemId) => {
              setIdentified((known) => new Set(known).add(itemId));
              const remark = identified.has(itemId) ? null : remarkOn(pack, person, itemId, shift.context.turn);
              if (remark) speak(remark, null);
              store.guideEvent(`item:${itemId}`);
            }}
            flags={upgradeEffect(pack, career, 'xray').flags ?? []}
            dog={dog.charges === undefined ? null : { left: chargesLeft(shift, dog), found: sniffed, onSniff: () => setSniffed(store.sniff()) }}
          />
        );
      case 'talk':
        return (
          <TalkPanel
            person={person}
            asked={asked}
            onAsk={(questionId) => {
              const answer = person.answers[questionId];
              if (answer) speak(answer, questionId);
              setAsked((known) => new Set(known).add(questionId));
              store.guideEvent(`ask:${questionId}`);
            }}
            canPress={(questionId) => canPress(pack, shift, questionId)}
            onPress={(questionId) => {
              const caught = store.press(questionId);
              if (caught === null) return;
              feedback(caught ? 'coin' : 'wrong');
              speak(pressReply(pack, person, questionId).line, questionId);
            }}
            pressed={pressed}
          />
        );
      case 'rules':
        return <RulesPanel person={person} ordinary={!daily} />;
    }
  };

  const stage = (size: number) => (
    <TravelerStage
      person={person}
      line={line}
      companionSpeaks={speaker === 'companion'}
      shifty={speaker !== null && person.tells[speaker] !== undefined}
      size={size}
      tall={wide}
    />
  );
  const paperwork = (
    <>
      <TabBar
        active={tab}
        onSelect={(next) => {
          setTab(next);
          store.guideEvent(`tab:${next}`);
        }}
      />
      <View style={[styles.sheet, wide && styles.wideSheet]}>
        <ScrollView key={tab} contentContainerStyle={styles.panel} testID={`panel-${tab}`}>
          <EventNote person={person} />
          {panel(tab)}
          {/* Room for both: whatever is open can be compared with the documents. */}
          {wide && <View style={styles.companion}>{panel(tab === 'docs' ? 'talk' : 'docs')}</View>}
        </ScrollView>
      </View>
    </>
  );
  const verdict = (
    <View style={[styles.decisions, wide && styles.wideDecisions]}>
      {step && <GuideBanner stepId={step.id} />}
      <DecisionBar
        day={shift.day}
        wanted={person.order?.wants ?? null}
        onDecide={(decision) => {
          feedback('stamp');
          store.guideEvent(`decide:${decision}`);
          store.decide(decision, Math.round(stopwatch.read()));
        }}
      />
    </View>
  );

  return (
    <HighlightContext value={step ? guideTarget(step, tab) : null}>
      <Screen scroll={false} testID="desk">
        <View style={styles.header}>
          <IconButton icon="pause" label={t('desk.pause')} onPress={() => setDialog('pause')} testID="pause" />
          <ShiftProgress shift={shift} />
          {!daily && <Reputation value={shift.reputation} max={pack.economy.maxReputation} compact={width < 400} />}
          {!daily && offersEnabled(pack, shift.day) && (
            <IconButton icon="bulb" label={t('desk.hint')} onPress={() => setDialog('hint')} face={colors.sun} testID="hint" />
          )}
        </View>
        {timed && !daily && <BonusTimer stopwatch={stopwatch} shift={shift} />}

        {wide ? (
          <View style={styles.wide}>
            <View style={styles.counter}>
              {stage(Math.min(300, height * 0.36))}
              {verdict}
            </View>
            <View style={styles.paperwork}>{paperwork}</View>
          </View>
        ) : (
          <>
            {stage(height < 620 ? 92 : height < 740 ? 116 : height < 860 ? 150 : 190)}
            {paperwork}
            {verdict}
          </>
        )}
      </Screen>

      {notice && dialog === null && <NoticeDialog key={notice.title} notice={notice} onClose={() => setNotices((open) => open.slice(1))} />}
      {dialog === 'pause' && (
        <Dialog title={t('desk.pause.title')} text={t('desk.pause.text')} onClose={() => setDialog(null)} testID="pause-dialog">
          <Button label={t('desk.pause.resume')} onPress={() => setDialog(null)} testID="resume" />
          <Button tone="secondary" label={t('desk.pause.quit')} onPress={() => router.dismissTo('/')} testID="quit" />
        </Dialog>
      )}
      {dialog === 'hint' && (
        <Dialog title={t('desk.hint')} onClose={() => setDialog(null)} testID="hint-dialog">
          {hint && (
            <View style={styles.hint} testID="hint-text">
              <Text center>{hint.clear === null ? t('desk.hint.none') : content(`hint.clear.${hint.clear}`)}</Text>
              {hint.ruledOut !== null && (
                <Text center>{t('desk.hint.ruledOut', { decision: content(`decision.${hint.ruledOut}`) })}</Text>
              )}
            </View>
          )}
          {canTakeHint(pack, shift) && (
            <RewardOffer
              title={t('offer.hint.title')}
              text={t('offer.hint.text', { n: hintsPerShift - shift.hintedCases.length })}
              onWatch={store.watchForHint}
              testID="watch-hint"
            />
          )}
          {!hint && !canTakeHint(pack, shift) && (
            <Text center testID="hint-used">
              {t('desk.hint.used')}
            </Text>
          )}
          <Button tone="secondary" label={t(canTakeHint(pack, shift) ? 'offer.no' : 'common.close')} onPress={() => setDialog(null)} testID="close-hint" />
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
  hint: { gap: 6 },
  wide: { flex: 1, flexDirection: 'row', gap: 16, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24 },
  counter: { flex: 1, justifyContent: 'space-between', gap: 16 },
  paperwork: { flex: 1.35 },
  companion: { marginTop: 20 },
  wideSheet: { borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
  wideDecisions: { borderRadius: 20 },
});
