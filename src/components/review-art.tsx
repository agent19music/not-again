import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation, Easing, FadeIn, ZoomIn, useAnimatedStyle, useReducedMotion,
  useSharedValue, withRepeat, withTiming, type SharedValue,
} from 'react-native-reanimated';
import Svg, { Rect } from 'react-native-svg';

import SafeText from '@/components/safe-text';
import { Colors, Motion, type ThemeColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { DAY_LABELS, formatDuration } from '@/lib/digest';
import { DAY, type Review } from '@/lib/year-review';

const TAU = Math.PI * 2;
export const bloomMarks = Array.from({ length: 72 }, (_, i) => i);

// The invitation, dial and charts share the same marks throughout the story.
export function bloom(t: number) {
  const radius = 123 + 17 * Math.cos(t * 4);
  return {
    x: 195 + radius * Math.sin(t), y: 171 - radius * Math.cos(t),
    h: 25 + 15 * Math.sin(t * 4), opacity: .62 + .38 * Math.cos(t - .5),
  };
}

export function ReviewEmblem({ year, still = false }: { year: number; still?: boolean }) {
  const colors = useTheme();
  const reduce = useReducedMotion() || still;
  const phase = useCycle(!reduce, 5400);
  const pulse = useAnimatedStyle(() => {
    if (reduce) return {};
    const breathe = 0.5 + 0.5 * Math.sin(phase.get());
    return { transform: [{ scale: .96 + breathe * .09 }, { rotate: .15 * Math.sin(phase.get()) + 'rad' }], opacity: 0.94 + breathe * 0.06 };
  });
  return (
    <Animated.View entering={reduce ? undefined : ZoomIn.duration(520)} style={styles.emblem} pointerEvents="none" accessible={false}>
      <Animated.View style={pulse}>
      <Svg width={116} height={116} viewBox="25 1 340 340">
        {bloomMarks.map(i => {
          const t = i * TAU / 72;
          const { x, y, h, opacity } = bloom(t);
          return <Rect key={i} x={x - 3} y={y - h / 2} width={6} height={h} rx={3}
            fill={colors.accent} opacity={opacity} rotation={i * 5} originX={x} originY={y} />;
        })}
      </Svg>
      </Animated.View>
      <SafeText variant="timer" maxFontSizeMultiplier={1} style={styles.emblemYear}>{year}</SafeText>
    </Animated.View>
  );
}

function bar(values: number[], i: number) {
  const week = values.length === 7;
  const max = Math.max(...values);
  const height = Math.max(2, values[i] * 194 / Math.max(1, max));
  return { x: 195 + (i - (values.length - 1) / 2) * (week ? 46 : 13),
    y: 274 - height / 2, h: height, w: week ? 31 : 8, peak: values[i] === max };
}

function pose(i: number, step: number, data: Review, colors: ThemeColors) {
  const t = i * TAU / 72;
  const angle = t > Math.PI ? t - TAU : t;
  const { accent, confettiOrange: orange, confettiYellow: yellow } = colors;
  const hidden = { x: 195, y: 171, w: 1, h: 1, rotation: 0, color: accent, opacity: 0 };
  switch (step) {
    case 0: return { ...hidden, ...bloom(t), w: 4.5, rotation: angle };
    case 1: {
      const radius = 132 + 8 * Math.sin(t * 3);
      const palette = [accent, orange, yellow, orange, accent, Colors.dark.accent];
      return { x: 195 + radius * Math.sin(t), y: 171 - radius * Math.cos(t),
        w: 5, h: 12 + 17 * Math.cos(t * 3) ** 2, rotation: angle,
        color: palette[Math.floor(i / 12)], opacity: .94 };
    }
    case 2: {
      // Large histories switch to one square per streak, never truncate a row of days.
      const per = data.repeats > 9 ? 1 : data.milestone;
      if (!per || i >= data.repeats * per) return hidden;
      const cols = per === 1 ? Math.min(9, data.repeats) : per;
      const rows = Math.ceil(Math.min(72, data.repeats * per) / cols);
      const pitch = Math.min(43, 300 / rows, 310 / cols);
      const k = i % cols;
      const side = Math.min(33, pitch * .82);
      return { ...hidden, x: 195 + (k - (cols - 1) / 2) * Math.min(pitch, 40),
        y: 171 + (Math.floor(i / cols) - (rows - 1) / 2) * pitch,
        w: side, h: side, color: k / cols < .42 ? accent : k / cols < .7 ? orange : yellow, opacity: 1 };
    }
    case 3: {
      if (i >= 60) return hidden;
      const a = i * TAU / 60;
      const major = i % 5 === 0;
      const radius = major ? 132 : 138;
      const hours = Math.floor((data.mean ?? 0) / 3600000);
      const scale = Math.max(60, Math.ceil(hours / 60) * 60);
      return { x: 195 + radius * Math.sin(a), y: 171 - radius * Math.cos(a),
        w: major ? 4 : 2.8, h: major ? 29 : 16, rotation: a > Math.PI ? a - TAU : a,
        color: i < Math.round(60 * hours / scale) ? accent : colors.border, opacity: 1 };
    }
    case 4:
    case 5: {
      const values = step === 4 ? data.weekdays : data.hours;
      if (i >= values.length) return hidden;
      const b = bar(values, i);
      return { ...hidden, ...b, color: values[i] ? accent : colors.border,
        opacity: b.peak || !values[i] ? 1 : .42 };
    }
    case 8: {
      const q = (i + 36) % 72;
      const wave = Math.sin(q / 71 * Math.PI);
      return { x: 39 + q * 4.4, y: 171 - 13 * Math.sin(q / 71 * TAU),
        w: 2.8, h: 5 + 70 * wave ** 3 * (.62 + .38 * Math.cos(q * .31)),
        opacity: .3 + .7 * wave, rotation: 0, color: q < 36 ? accent : q < 55 ? orange : yellow };
    }
    default: return hidden;
  }
}

// Five-column display glyphs from the approved recap, independent of system font metrics.
const glyphs = [
  '01110/10001/10011/10101/11001/10001/01110',
  '00100/01100/00100/00100/00100/00100/11111',
  '01110/10001/00001/00010/00100/01000/11111',
  '11110/00001/00001/01110/00001/00001/11110',
  '00010/00110/01010/10010/11111/00010/00010',
  '11111/10000/10000/11110/00001/00001/11110',
  '01110/10000/10000/11110/10001/10001/01110',
  '11111/00001/00010/00100/01000/01000/01000',
  '01110/10001/10001/01110/10001/10001/01110',
  '01110/10001/10001/01111/00001/00001/01110',
];

export function PixelDigits({ digits, cell, color }: { digits: string; cell: number; color: string }) {
  const width = (6 * digits.length - 1) * cell;
  return (
    <Svg width={width} height={cell * 7}>
      {Array.from(digits).map((digit, i) => glyphs[Number(digit)].split('/').map((line, y) =>
        Array.from(line).map((bit, x) => bit === '1' ? (
          <Rect key={i + '-' + y + '-' + x} x={(6 * i + x) * cell} y={y * cell}
            width={cell - .5} height={cell - .5} rx={.6} fill={color} />
        ) : null)
      ))}
    </Svg>
  );
}

function PixelNumber({ digits, year }: { digits: string; year: boolean }) {
  const colors = useTheme();
  const cell = year ? 7 : digits.length > 2 ? 10 : 13;
  return (
    <View style={{ position: 'absolute', top: year ? 146.5 : 105 + (91 - 7 * cell) / 2 }}>
      <PixelDigits digits={digits} cell={cell} color={colors.text} />
    </View>
  );
}

function ChartLabels({ values }: { values: number[] }) {
  const week = values.length === 7;
  return values.map((value, i) => {
    const { x, h, peak } = bar(values, i);
    return (
      <View key={i} style={[styles.axis, { left: x - 21 }]}>
        {(week || peak) && <SafeText variant="label" maxFontSizeMultiplier={1}
          color={peak ? 'accentSoftText' : 'textSecondary'} style={[styles.tick, { top: 244 - h }]}>{value}</SafeText>}
        {(week || i % 6 === 0) && <SafeText variant="label" maxFontSizeMultiplier={1}
          color={week && peak ? 'accentSoftText' : 'textSecondary'} style={[styles.tick, { top: 289 }]}>
          {week ? DAY_LABELS[i] : ['12a', '6a', '12p', '6p'][i / 6]}
        </SafeText>}
      </View>
    );
  });
}

// One UI-thread clock per chapter. Stable chart heights keep the data readable.
function useCycle(enabled: boolean, duration: number) {
  const phase = useSharedValue(0);
  useEffect(() => {
    if (!enabled) return;
    phase.set(withRepeat(withTiming(TAU, { duration, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(phase);
  }, [duration, enabled, phase]);
  return phase;
}

function Mark({ index, step, mark, phase, reveal, reduce }: {
  index: number; step: number; mark: ReturnType<typeof pose>;
  phase: SharedValue<number>; reveal: SharedValue<number>; reduce: boolean;
}) {
  const { x, y, w, h, opacity, color, rotation } = mark;
  const style = useAnimatedStyle(() => {
    if (reduce) return { opacity, transform: [{ rotate: rotation + 'rad' }] };
    const order = index / [72, 72, 28, 60, 7, 24, 1, 1, 72][step];
    const local = Math.max(0, Math.min(1, (reveal.get() - Math.min(order, 1) * .5) / .5));
    const open = 1 - (1 - local) ** 3;
    const time = phase.get();
    const wave = Math.sin(time - order * TAU);
    const breath = Math.sin(time);
    if (step === 4 || step === 5) {
      // Sweep light across the bars without shifting their baseline or values.
      const glow = ((1 + wave) / 2) ** 3;
      return {
        opacity: open * (opacity === 1 ? .8 + .2 * glow : .34 + .44 * glow),
        transform: [{ translateY: h * (1 - open) / 2 }, { scaleY: open }],
      };
    }
    const tiles = step === 2;
    const closing = step === 8;
    const ripple = Math.sin(time - x * .032);
    const radial = .055 * breath + .018 * wave;
    const dx = tiles || closing ? 0 : (x - 195) * radial;
    const dy = closing ? 13 * ripple : tiles ? 4 * ripple : (y - 171) * radial;
    return {
      opacity: opacity * open * (.88 + .12 * (tiles ? ripple : wave)),
      transform: [
        { translateX: dx },
        { translateY: dy + (1 - open) * 16 },
        { rotate: rotation + 'rad' },
        { scaleX: open * (tiles ? .94 + .06 * ripple : 1) },
        { scaleY: open * (closing ? 1 + .42 * ripple : tiles ? .94 + .06 * ripple : 1 + .23 * wave) },
      ],
    };
  });
  return <Animated.View style={[{ position: 'absolute', left: x - w / 2, top: y - h / 2,
    width: w, height: h, backgroundColor: color,
    borderRadius: step === 2 ? 6 : Math.min(w, h) / 2 }, style]} />;
}

export function ReviewArt({ step, data, width, still = false }: { step: number; data: Review; width: number; still?: boolean }) {
  const colors = useTheme();
  const reduce = useReducedMotion() || still;
  const phase = useCycle(!reduce, 5400);
  const reveal = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (!reduce) reveal.set(withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [reduce, reveal]);
  const scale = width / 390;
  const duration = step === 1 ? data.best : data.mean ?? 0;
  const unit = step === 1 && duration >= DAY ? 'days' : duration >= 3600000 ? 'hours' : 'minutes';
  const number = Math.floor(duration / (unit === 'days' ? DAY : unit === 'hours' ? 3600000 : 60000));
  const digits = step === 0 ? String(data.year) : String(number).padStart(2, '0');
  return (
    <View style={{ height: 348 * scale, width, alignItems: 'center', justifyContent: 'center' }}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={{ width: 390, height: 348, transform: [{ scale }] }}>
        {bloomMarks.map(i => {
          const m = pose(i, step, data, colors);
          return m.opacity ? <Mark key={i} index={i} step={step} mark={m}
            phase={phase} reveal={reveal} reduce={reduce} /> : null;
        })}
        <Animated.View key={step} entering={reduce ? undefined : FadeIn.delay(270).duration(Motion.timing.gentle * 2)}
          style={[StyleSheet.absoluteFill, styles.center]}>
          {[0, 1, 3].includes(step) && <>
            <PixelNumber digits={digits} year={step === 0} />
            {step !== 0 && <SafeText variant="heading" style={styles.unit}>{number === 1 ? unit.slice(0, -1) : unit}</SafeText>}
          </>}
          {step === 3 && data.median !== null &&
            <SafeText variant="label" color="textSecondary" style={styles.median}>Median   {formatDuration(data.median)}</SafeText>}
          {step === 4 && <ChartLabels values={data.weekdays} />}
          {step === 5 && <ChartLabels values={data.hours} />}
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  axis: { position: 'absolute', top: 0, width: 42 },
  tick: { position: 'absolute', width: 42, textAlign: 'center' },
  median: { position: 'absolute', top: 325 },
  unit: { position: 'absolute', top: 208 },
  emblem: { width: 116, height: 116, alignItems: 'center', justifyContent: 'center' },
  emblemYear: { position: 'absolute', fontSize: 26, lineHeight: 32 },
});
