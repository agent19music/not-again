import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import * as Haptics from 'expo-haptics';

import SafeText from '@/components/safe-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  formatContributionCaption,
  WEEKDAY_LABELS,
  type ContributionDay,
  type ContributionGrid as ContributionGridData,
  type ContributionLevel,
} from '@/lib/contribution';

const WEEKDAY_TICKS = [0, 2, 4];
const MIN_BLOCK = 11;
const MAX_BLOCK = 16;
const GAP = 3;
const LABEL_COL = 18;
const MONTH_ROW = 16;

function levelFill(level: ContributionLevel, accent: string, empty: string): string {
  if (level === 0) return empty;
  if (level === 1) return accent;
  return accent;
}

function levelOpacity(level: ContributionLevel): number {
  if (level === 0) return 1;
  return [0, 0.28, 0.48, 0.72, 1][level];
}

export function ContributionGrid({
  grid,
  title,
}: {
  grid: ContributionGridData;
  title: string;
}) {
  const colors = useTheme();
  const { width } = useWindowDimensions();
  const [selected, setSelected] = useState<ContributionDay | null>(null);

  const weekCount = Math.max(1, grid.weeks.length);
  const inner = width - Spacing.s20 * 2;
  const available = inner - LABEL_COL;
  const fitted = Math.floor((available - GAP * (weekCount - 1)) / weekCount);
  const scrolls = fitted < MIN_BLOCK;
  const block = scrolls ? MIN_BLOCK : Math.min(MAX_BLOCK, Math.max(MIN_BLOCK, fitted));
  const calendarWidth = weekCount * block + (weekCount - 1) * GAP;
  const calendarHeight = 7 * block + 6 * GAP;

  const monthOffsets = useMemo(() => {
    return grid.months.map((month) => ({
      ...month,
      left: month.weekIndex * (block + GAP),
    }));
  }, [grid.months, block]);

  const caption = selected
    ? formatContributionCaption(selected)
    : `${grid.total} this period`;

  function onPressDay(day: ContributionDay) {
    setSelected(day);
    if (process.env.EXPO_OS === 'ios') {
      Haptics.selectionAsync().catch(() => {});
    }
  }

  const calendar = (
    <View style={{ width: calendarWidth }}>
      <View style={[styles.monthRow, { height: MONTH_ROW }]}>
        {monthOffsets.map((month) => (
          <SafeText
            key={`${month.weekIndex}-${month.label}`}
            variant="caption"
            color="textMuted"
            style={[styles.monthLabel, { left: month.left }]}>
            {month.label}
          </SafeText>
        ))}
      </View>
      <View style={[styles.weeks, { height: calendarHeight, gap: GAP }]}>
        {grid.weeks.map((week, weekIndex) => (
          <View key={weekIndex} style={[styles.week, { gap: GAP, width: block }]}>
            {week.map((day, dayIndex) => {
              if (!day) {
                return <View key={dayIndex} style={{ width: block, height: block }} />;
              }
              const active = selected?.date === day.date;
              const fill = levelFill(day.level, colors.accent, colors.surfaceAlt);
              return (
                <Pressable
                  key={day.date}
                  onPress={() => onPressDay(day)}
                  accessibilityRole="button"
                  accessibilityLabel={formatContributionCaption(day)}
                  style={[
                    styles.cell,
                    {
                      width: block,
                      height: block,
                      backgroundColor: fill,
                      opacity: day.inRange ? levelOpacity(day.level) : 0.28,
                      borderRadius: Math.min(Radius.xs / 2, 3),
                      borderWidth: active ? 1 : 0,
                      borderColor: colors.text,
                    },
                  ]}
                />
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );

  return (
    <View style={styles.wrap}>
      <SafeText variant="label" color="textSecondary">
        {title}
      </SafeText>
      <View style={styles.body}>
        <View style={[styles.weekdayCol, { paddingTop: MONTH_ROW, gap: GAP }]}>
          {WEEKDAY_LABELS.map((label, index) => (
            <View key={label} style={{ height: block, justifyContent: 'center' }}>
              {WEEKDAY_TICKS.includes(index) ? (
                <SafeText variant="caption" color="textMuted">
                  {label.charAt(0)}
                </SafeText>
              ) : null}
            </View>
          ))}
        </View>
        {scrolls ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.scroll}>
            {calendar}
          </ScrollView>
        ) : (
          calendar
        )}
      </View>
      <View style={styles.footer}>
        <SafeText variant="caption" color="textMuted" tabular>
          {caption}
        </SafeText>
        <View style={styles.legend}>
          <SafeText variant="caption" color="textMuted">
            Less
          </SafeText>
          {([0, 1, 2, 3, 4] as ContributionLevel[]).map((level) => (
            <View
              key={level}
              style={[
                styles.legendSwatch,
                {
                  backgroundColor: levelFill(level, colors.accent, colors.surfaceAlt),
                  opacity: levelOpacity(level),
                },
              ]}
            />
          ))}
          <SafeText variant="caption" color="textMuted">
            More
          </SafeText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: Spacing.s12,
  },
  body: {
    flexDirection: 'row',
    gap: Spacing.s4,
  },
  weekdayCol: {
    width: LABEL_COL,
    justifyContent: 'flex-start',
  },
  monthRow: {
    position: 'relative',
  },
  monthLabel: {
    position: 'absolute',
    top: 0,
  },
  weeks: {
    flexDirection: 'row',
  },
  week: {
    flexDirection: 'column',
  },
  cell: {
    borderCurve: 'continuous',
  },
  scroll: {
    flexGrow: 1,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.s12,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendSwatch: {
    width: 10,
    height: 10,
    borderRadius: 2,
  },
});
