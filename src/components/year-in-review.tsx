import AsyncStorage from '@react-native-async-storage/async-storage';
import { ArrowRightIcon } from 'phosphor-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ReviewArt, ReviewEmblem } from '@/components/review-art';
import { prefetchPlaces, ReviewRankings } from '@/components/review-rankings';
import SafeText from '@/components/safe-text';
import { ShareSheet } from '@/components/share-sheet';
import { Motion, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { GoonEntry } from '@/lib/goon-store';
import { story } from '@/lib/review-story';
import { reviewYears, yearReview } from '@/lib/year-review';

const completed = new Set<number>();
const completionKey = (year: number) => 'gooned.review.completed.v1.' + year;

export function YearInReview({ entries, now }: { entries: GoonEntry[]; now: number }) {
  const colors = useTheme();
  const [selected, setSelected] = useState<number | null>(null);
  const years = useMemo(() => reviewYears(entries, now), [entries, now]);
  if (!years.length) return null;

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={'Open ' + years[0] + ' Year in Review'}
        onPress={() => setSelected(years[0])}
        style={({ pressed }) => [styles.card, { backgroundColor: colors.surface,
          borderColor: colors.border, opacity: pressed ? .8 : 1 }]}>
        <View style={styles.invite}>
          <SafeText variant="heading">Year in Review</SafeText>
          <View style={[styles.pill, { backgroundColor: colors.accentSoft }]}>
            <SafeText variant="label" color="accentSoftText">Take a look</SafeText>
            <ArrowRightIcon size={15} weight="bold" color={colors.accentSoftText} />
          </View>
        </View>
        <ReviewEmblem year={years[0]} />
      </Pressable>
      {selected !== null && years.includes(selected) && (
        <ReviewModal key={selected} entries={entries} year={selected} years={years}
          select={setSelected} close={() => setSelected(null)} now={now} />
      )}
    </>
  );
}

function ReviewModal({ entries, year, now, years, select, close }: {
  entries: GoonEntry[]; year: number; now: number; years: number[];
  select: (year: number) => void; close: () => void;
}) {
  const colors = useTheme();
  const reduce = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const artWidth = Math.min(width, 390, Math.max(270, height * .49));
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [history, setHistory] = useState<number[]>(() => completed.has(year) ? [8] : []);
  useEffect(() => {
    if (completed.has(year)) return;
    let active = true;
    void AsyncStorage.getItem(completionKey(year)).catch(() => null).then(value => {
      if (!active) return;
      if (value === '1') completed.add(year);
      setHistory(value === '1' ? [8] : [0]);
    });
    return () => { active = false; };
  }, [year]);
  const [sharing, setSharing] = useState(false);
  const [openedAt] = useState(now);
  const data = useMemo(() => yearReview(entries, year, openedAt), [entries, year, openedAt]);
  const { steps, chapters, sites, people } = useMemo(() => story(data), [data]);
  // Only the open recap preloads place icons, never Stats or the people list.
  useEffect(() => { prefetchPlaces(sites); }, [sites]);
  if (!history.length) return null;
  const step = history[history.length - 1];
  const index = steps.indexOf(step);
  const next = steps[index + 1];
  const [chapter, title, description, action] = chapters[step];
  const privateNext = next === 6 || next === 7;
  const button = next == null ? 'Replay' : next === 8 ? 'One last thing' :
    next === 7 ? 'Show top people' : next === step + 1 ? action : 'Continue';
  const ranking = step === 6 || step === 7;

  function forward(target?: number) {
    if (target === 8) {
      completed.add(year);
      void AsyncStorage.setItem(completionKey(year), '1').catch(() => {});
    }
    scroll.current?.scrollTo({ y: 0, animated: false });
    setHistory(target == null ? [0] : [...history, target]);
  }
  function back() {
    if (history.length === 1) return close();
    scroll.current?.scrollTo({ y: 0, animated: false });
    setHistory(history.slice(0, -1));
  }

  return (
    <Modal visible onRequestClose={back} presentationStyle="fullScreen">
      <SafeAreaView edges={{ top: 'maximum', bottom: 'maximum', left: 'additive', right: 'additive' }}
        style={[styles.fill, { backgroundColor: colors.background }]}>
        <View style={styles.wrap}>
          <View style={styles.header}>
            <SafeText variant="headline">{year}</SafeText>
            <View style={styles.headerActions}>
              {step !== 8 && <Pressable accessibilityRole="button" accessibilityLabel="Share Year in Review"
                onPress={() => setSharing(true)} style={styles.link}>
                <SafeText variant="reviewBody" color="textSecondary">Share</SafeText>
              </Pressable>}
              <Pressable accessibilityRole="button" onPress={close} style={styles.link}>
                <SafeText variant="reviewBody" color="textSecondary">Close</SafeText>
              </Pressable>
            </View>
          </View>
          <View style={styles.track} accessible accessibilityLabel={`Step ${index + 1} of ${steps.length}`}>
            {steps.map((id, i) => <View key={id} style={[styles.segment,
              { backgroundColor: i <= index ? colors.accent : colors.border }]} />)}
          </View>
          <ScrollView ref={scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <View style={[styles.art, { minHeight: 348 * artWidth / 390 }]}>
              {!ranking && <View style={styles.center}>
                <ReviewArt key={step} step={step} data={data} width={artWidth} />
              </View>}
              {ranking && <ReviewRankings key={step} sites={step === 6} items={step === 6 ? sites : people} />}
            </View>
            <Animated.View key={step} entering={reduce ? undefined : FadeInDown.duration(Motion.timing.gentle * 2)}
              style={styles.words} accessible accessibilityLiveRegion="polite">
              <SafeText variant="reviewLabel" color="accentSoftText" style={styles.text}>{chapter}</SafeText>
              <SafeText variant="reviewTitle" style={styles.text}>{title}</SafeText>
              <SafeText variant="reviewBody" color="textSecondary" style={styles.text}>{description}</SafeText>
            </Animated.View>
            {(step === 0 || step === 8) && years.length > 1 && (
              <View style={styles.years}>
                {years.map(item => (
                  <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: item === year }}
                    style={styles.link} onPress={() => select(item)}>
                    <SafeText variant="headline" color={item === year ? 'accentSoftText' : 'textSecondary'}>
                      {item}
                    </SafeText>
                  </Pressable>
                ))}
              </View>
            )}
            <View style={styles.actions}>
              {privateNext && <Pressable accessibilityRole="button" style={styles.link} onPress={() => forward(8)}>
                <SafeText color="textSecondary">{next === 6 && people.length ? 'Skip places and people' : next === 6 ? 'Skip places' : 'Skip people'}</SafeText>
              </Pressable>}
              {step === 8 && (
                <Pressable accessibilityRole="button" style={({ pressed }) => [styles.primary,
                  { backgroundColor: colors.neutralFill, opacity: pressed ? .8 : 1 }]} onPress={() => setSharing(true)}>
                  <SafeText variant="headline" color="onNeutralFill">Share</SafeText>
                </Pressable>
              )}
              <Pressable accessibilityRole="button" style={({ pressed }) => [styles.primary,
                { backgroundColor: step === 8 ? colors.surfaceAlt : colors.neutralFill, opacity: pressed ? .8 : 1 }]}
                onPress={() => forward(next)}>
                <SafeText variant="headline" color={step === 8 ? 'text' : 'onNeutralFill'}>{button}</SafeText>
              </Pressable>
              {step !== 8 && <Pressable accessibilityRole="button" style={styles.link} onPress={back}>
                <SafeText color="textSecondary">{step === 0 ? 'Maybe later' : 'Back'}</SafeText>
              </Pressable>}
            </View>
          </ScrollView>
        </View>
      </SafeAreaView>
      {sharing && <ShareSheet data={data} sites={sites} people={people} close={() => setSharing(false)} />}
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.card, borderWidth: 1, flexDirection: 'row', alignItems: 'center',
    paddingLeft: Spacing.s20, paddingRight: Spacing.s12, paddingVertical: Spacing.s8 },
  invite: { flex: 1, gap: Spacing.s12, alignItems: 'flex-start' },
  pill: { borderRadius: Radius.pill, flexDirection: 'row', alignItems: 'center', gap: Spacing.s8,
    paddingVertical: Spacing.s8, paddingHorizontal: Spacing.s12 },
  fill: { flex: 1, alignItems: 'center', paddingTop: 23, paddingBottom: 18 },
  wrap: { width: '100%', maxWidth: 480, flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.s24, height: Spacing.s64 },
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  link: { minHeight: Spacing.s48, minWidth: Spacing.s48, alignItems: 'center', justifyContent: 'center' },
  track: { flexDirection: 'row', gap: Spacing.s4, marginHorizontal: Spacing.s24 },
  segment: { flex: 1, height: 3, borderRadius: Radius.pill },
  content: { flexGrow: 1, paddingTop: Spacing.s24, paddingBottom: Spacing.s12 },
  art: { justifyContent: 'center' },
  center: { alignItems: 'center' },
  words: { gap: 14, paddingHorizontal: Spacing.s24, marginVertical: Spacing.s16 },
  text: { textAlign: 'center' },
  years: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: Spacing.s12 },
  actions: { marginTop: 'auto', gap: Spacing.s8, paddingHorizontal: Spacing.s24 },
  primary: { alignItems: 'center', justifyContent: 'center', minHeight: 56, borderRadius: Radius.pill },
});
