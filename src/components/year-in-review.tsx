import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ReviewCalendar } from '@/components/review-calendar';
import SafeText from '@/components/safe-text';
import { Motion, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { GoonEntry } from '@/lib/goon-store';
import { reviewYears, yearReview } from '@/lib/year-review';

function shortDate(date: Date) {
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function YearInReview({ entries, now }: { entries: GoonEntry[]; now: number }) {
  const colors = useTheme();
  const [selected, setSelected] = useState<number | null>(null);
  const [step, setStep] = useState(0);
  const years = reviewYears(entries, now);
  if (!years.length) return null;

  function open(year: number) {
    setSelected(year);
    setStep(0);
  }
  function close() {
    setSelected(null);
  }

  if (selected === null || !years.includes(selected)) {
    return (
      <Pressable accessibilityRole="button" onPress={() => open(years[0])}
        style={[styles.invite, { backgroundColor: colors.accentSoft }]}>
        <SafeText variant="headline" color="accentSoftText">Your year in review</SafeText>
        <SafeText>Take a look at {years[0]} if you feel like it.</SafeText>
      </Pressable>
    );
  }

  const { months, count, gap } = yearReview(entries, selected, now);
  const current = selected === new Date(now).getFullYear();
  const range = gap && (gap.days === 1 ? shortDate(gap.start) :
    `${shortDate(gap.start)} – ${shortDate(gap.end)}`);
  const titles = [
    current ? `${selected} so far.` : `A look at ${selected}.`,
    count === 1 ? 'One day with an entry.' : `${count} days with entries.`,
    gap ? (gap.days === 1 ? 'A day in between.' : `${gap.days} days in between.`) : 'One thing to keep.',
  ];
  const copy = [
    'A quick look at your log. You can leave whenever you like.',
    'Each pink square is a day you logged something. The rest of the story is yours.',
    gap ? `${range} passed without an entry. What do you remember about that time?` :
      'Think of one small thing that made a hard day easier. Would it help to try it again?',
  ];

  return (
    <Modal visible onRequestClose={close} presentationStyle="fullScreen">
      <SafeAreaView style={[styles.fill, { backgroundColor: colors.background }]}>
        <View style={styles.header}>
          <SafeText variant="headline">{selected}   ·   {step + 1} of 3</SafeText>
          <Pressable accessibilityRole="button" onPress={close} style={styles.link}>
            <SafeText color="textSecondary">Close</SafeText>
          </Pressable>
        </View>
        <View style={[styles.track, { backgroundColor: colors.border }]}>
          <View style={{ flex: step + 1, backgroundColor: colors.accent }} />
          <View style={{ flex: 2 - step }} />
        </View>
        <ScrollView key={selected} contentContainerStyle={styles.content}>
          <ReviewCalendar year={selected} months={months} days={gap?.days} now={now} step={step} />
          <Animated.View key={step} entering={FadeIn.duration(Motion.timing.gentle)}
            style={styles.words} accessible accessibilityLiveRegion="polite">
            <SafeText variant="title" style={styles.center}>{titles[step]}</SafeText>
            <SafeText color="textSecondary" style={styles.center}>{copy[step]}</SafeText>
          </Animated.View>
          {step === 0 && years.length > 1 && (
            <View style={styles.years}>
              {years.map(year => (
                <Pressable key={year} accessibilityRole="button" accessibilityState={{ selected: selected === year }}
                  style={styles.link} onPress={() => open(year)}>
                  <SafeText variant="headline" color={selected === year ? 'accentSoftText' : 'textSecondary'}>
                    {year}
                  </SafeText>
                </Pressable>
              ))}
            </View>
          )}
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" style={[styles.primary, { backgroundColor: colors.neutralFill }]}
              onPress={() => step === 2 ? close() : setStep(step + 1)}>
              <SafeText variant="headline" color="onNeutralFill">
                {step === 0 ? 'Take a look' : step === 1 ? 'One reflection' : 'Done'}
              </SafeText>
            </Pressable>
            <Pressable accessibilityRole="button" style={styles.link}
              onPress={() => step === 0 ? close() : setStep(step - 1)}>
              <SafeText color="textSecondary">{step === 0 ? 'Maybe later' : 'Back'}</SafeText>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  invite: { padding: Spacing.s20, gap: Spacing.s4, borderRadius: Radius.md },
  fill: { flex: 1, paddingHorizontal: Spacing.s24 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  link: { minHeight: Spacing.s48, minWidth: Spacing.s48, alignItems: 'center', justifyContent: 'center' },
  track: { height: 3, flexDirection: 'row', overflow: 'hidden', borderRadius: Radius.pill },
  content: { flexGrow: 1, paddingVertical: Spacing.s20, gap: Spacing.s24, justifyContent: 'space-evenly' },
  words: { gap: Spacing.s12 },
  center: { textAlign: 'center' },
  years: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: Spacing.s12 },
  actions: { gap: Spacing.s4 },
  primary: { alignItems: 'center', padding: Spacing.s16, borderRadius: Radius.pill },
});
