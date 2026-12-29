import { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming, type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import SafeText from '@/components/safe-text';
import { Motion, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { MONTH_LABELS } from '@/lib/contribution';

type CalendarProps = {
  year: number;
  months: Set<number>[];
  now: number;
  step: number;
  days?: number;
};

function Month({ year, now, index, dates, size, progress }: Pick<CalendarProps, 'year' | 'now'> & {
  index: number;
  dates: Set<number>;
  size: number;
  progress: SharedValue<number>;
}) {
  const colors = useTheme();
  const angle = (index / 12) * Math.PI * 2;
  const x = ((index % 3) - 1) * size;
  const y = (Math.floor(index / 3) - 1.5) * size;
  const tile = useAnimatedStyle(() => {
    const t = progress.get();
    const radius = size * interpolate(t, [0, 1, 2], [1.12, 0, 0]);
    const grid = 1 - Math.abs(t - 1);
    return {
      opacity: Math.min(1, 2 - t),
      transform: [
        { translateX: x * grid + radius * Math.sin(angle) },
        { translateY: y * grid - radius * Math.cos(angle) },
        { rotate: (1 - grid) * (angle % (Math.PI / 2)) + 'rad' },
        { scale: 0.42 + 0.58 * grid },
      ],
    };
  });
  const cover = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - progress.get()) * (0.28 + 0.72 * index / 11),
  }));
  const calendar = useAnimatedStyle(() => ({ opacity: 1 - Math.abs(progress.get() - 1) }));

  // Batch a month's squares into two paths instead of animating 365 individual views.
  const offset = (new Date(year, index, 1).getDay() + 6) % 7;
  let empty = '';
  let marked = '';
  const last = new Date(year, index + 1, 0).getDate();
  for (let day = 1; day <= last; day++) {
    if (+new Date(year, index, day) > now) break;
    const slot = offset + day - 1;
    const square = `M${slot % 7 * 10} ${Math.floor(slot / 7) * 10}h8v8h-8z`;
    if (dates.has(day)) marked += square;
    else empty += square;
  }
  return (
    <Animated.View style={[styles.month, { width: size, height: size }, tile]}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.cover, { backgroundColor: colors.accent }, cover]} />
      <Animated.View style={[styles.center, calendar]}>
        <SafeText variant="caption" color="textSecondary" maxFontSizeMultiplier={1.15}>
          {MONTH_LABELS[index]}
        </SafeText>
        <Svg width={size * 0.78} height={size * 0.68} viewBox="0 0 68 58">
          {!!empty && <Path d={empty} fill={colors.handle} opacity={0.48} />}
          {!!marked && <Path d={marked} fill={colors.accent} opacity={0.78} />}
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}

export function ReviewCalendar({ year, months, now, step, days }: CalendarProps) {
  const { width, height } = useWindowDimensions();
  const size = Math.max(64, Math.min(96, (width - Spacing.s48) / 3, height / 9));
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(withTiming(step, {
      duration: Motion.timing.gentle * 2,
      easing: Easing.inOut(Easing.cubic),
    }));
  }, [step, progress]);
  const closing = useAnimatedStyle(() => ({
    opacity: Math.max(0, progress.get() - 1),
    transform: [{ scale: 0.8 + 0.1 * progress.get() }],
  }));

  return (
    <View style={[styles.center, { height: size * 4 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {months.map((dates, index) => (
        <Month key={index} {...{ year, now, dates, index, size, progress }} />
      ))}
      <Animated.View style={closing}>
        <SafeText variant="timer" color="accent" maxFontSizeMultiplier={1}
          style={{ fontSize: size * 1.4, lineHeight: size * 1.7 }}>
          {days ?? year}
        </SafeText>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  month: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  cover: { borderRadius: Radius.md },
});
