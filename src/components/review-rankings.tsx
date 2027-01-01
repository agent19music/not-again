import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';

import SafeText from '@/components/safe-text';
import { Motion, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { RankedLabel } from '@/lib/digest';
import { faviconDomain } from '@/lib/year-review';

const bundled = new Map<string, number>([
  ['reddit.com', require('../../assets/favicons/reddit.com.png')],
  ['x.com', require('../../assets/favicons/x.com.png')],
  ['youtube.com', require('../../assets/favicons/youtube.com.png')],
]);

function iconUrl(domain: string) {
  return 'https://www.google.com/s2/favicons?sz=128&domain=' + encodeURIComponent(domain);
}

export function prefetchPlaces(items: RankedLabel[]) {
  const domains = new Set(items.slice(0, 3).map(item => faviconDomain(item.label)));
  for (const domain of domains) {
    if (domain && !bundled.has(domain)) {
      void Image.prefetch(iconUrl(domain)).catch(() => false);
    }
  }
}

function Meter({ ratio, index }: { ratio: number; index: number }) {
  const colors = useTheme();
  const reduce = useReducedMotion();
  const progress = useSharedValue(reduce ? 1 : 0);
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    progress.set(withDelay(100 + index * 110,
      withTiming(1, { duration: 720, easing: Easing.out(Easing.cubic) })));
    pulse.set(withDelay(750 + index * 280, withRepeat(
      withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.sin) }), -1, true)));
  }, [index, progress, pulse, reduce]);
  const fill = useAnimatedStyle(() => {
    const breathe = reduce ? 0 : pulse.get();
    return {
      transform: [{ scaleX: progress.get() }],
      opacity: (index ? .6 : 1) * (reduce ? 1 : .68 + breathe * .32),
    };
  });
  return (
    <View style={[styles.track, { backgroundColor: colors.border }]}>
      <Animated.View style={[styles.track, fill, { transformOrigin: 'left center',
        backgroundColor: colors.accent, width: `${ratio * 100}%` }]} />
    </View>
  );
}

function Badge({ label, domain }: { label: string; domain: string | null }) {
  const colors = useTheme();
  const [failed, setFailed] = useState(false);
  const source = domain && (bundled.get(domain) ?? { uri: iconUrl(domain) });
  const icon = source && !failed;
  return (
    <View style={[styles.badge, { backgroundColor: icon ? colors.onAccent : colors.accentSoft,
      borderRadius: domain ? Radius.md : Radius.pill }]}>
      {source && !failed ? <Image source={source} style={styles.icon} onError={() => setFailed(true)} /> :
        <SafeText variant="subheading" color="accentSoftText">{Array.from(label)[0]?.toUpperCase()}</SafeText>}
    </View>
  );
}

export function ReviewRankings({ sites, items }: { sites: boolean; items: RankedLabel[] }) {
  const reduce = useReducedMotion();
  const rows = items.slice(0, sites ? 3 : 4).map(item => ({
    ...item, domain: sites ? faviconDomain(item.label) : null,
  }));
  return (
    <Animated.View entering={reduce ? undefined : FadeIn.duration(Motion.timing.gentle)} style={styles.panel}>
      <View style={styles.heading}>
        <SafeText variant="label" color="textSecondary">{sites ? 'Place' : 'Name'}</SafeText>
        <SafeText variant="label" color="textSecondary">Entries</SafeText>
      </View>
      {rows.map(({ label, count, domain }, i) => (
        <Animated.View key={label} entering={reduce ? undefined : FadeInDown.delay(i * 100).duration(450)}
          style={styles.row} accessible accessibilityLabel={label + ', ' + count}>
          <Badge label={label} domain={domain} />
          <View style={styles.detail}>
            <View style={styles.heading}>
              <SafeText variant="subheading" numberOfLines={1} style={styles.name}>{label}</SafeText>
              <SafeText variant="subheading" tabular>{count}</SafeText>
            </View>
            <Meter ratio={count / rows[0].count} index={i} />
          </View>
        </Animated.View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  panel: { paddingHorizontal: Spacing.s28, minHeight: 348, justifyContent: 'space-evenly', gap: Spacing.s8 },
  heading: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.s12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s16, minHeight: 60 },
  detail: { flex: 1, gap: Spacing.s12 },
  name: { flexShrink: 1 },
  badge: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 36, height: 36, borderRadius: Radius.xs },
  track: { height: 6, borderRadius: Radius.pill },
});
