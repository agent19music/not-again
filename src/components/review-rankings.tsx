import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';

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

function Badge({ label, domain, online }: { label: string; domain: string | null; online: boolean }) {
  const colors = useTheme();
  const [failed, setFailed] = useState(false);
  const source = domain && (bundled.get(domain) ?? (online
    ? { uri: 'https://www.google.com/s2/favicons?sz=128&domain=' + encodeURIComponent(domain) }
    : null));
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
  const colors = useTheme();
  const reduce = useReducedMotion();
  const [online, setOnline] = useState(false);
  const rows = items.slice(0, sites ? 3 : 4).map(item => ({
    ...item, domain: sites ? faviconDomain(item.label) : null,
  }));
  const missing = rows.some(r => r.domain && !bundled.has(r.domain));
  return (
    <Animated.View entering={reduce ? undefined : FadeIn.duration(Motion.timing.gentle)} style={styles.panel}>
      <View style={styles.heading}>
        <SafeText variant="label" color="textSecondary">{sites ? 'Site' : 'Name'}</SafeText>
        <SafeText variant="label" color="textSecondary">Entries</SafeText>
      </View>
      {rows.map(({ label, count, domain }, i) => (
        <View key={label} style={styles.row} accessible accessibilityLabel={label + ', ' + count}>
          <Badge label={label} domain={domain} online={online} />
          <View style={styles.detail}>
            <View style={styles.heading}>
              <SafeText variant="subheading" numberOfLines={1} style={styles.name}>{label}</SafeText>
              <SafeText variant="subheading" tabular>{count}</SafeText>
            </View>
            <View style={[styles.track, { backgroundColor: colors.border }]}>
              <View style={[styles.track, { backgroundColor: colors.accent, width: `${count * 100 / rows[0].count}%`,
                opacity: i ? .6 : 1 }]} />
            </View>
          </View>
        </View>
      ))}
      {missing && !online && (
        <Pressable accessibilityRole="button" onPress={() => setOnline(true)} style={styles.load}>
          <SafeText variant="label" color="accentSoftText">Load site icons via Google</SafeText>
          <SafeText variant="caption" color="textSecondary">Sends the missing domain names to Google.</SafeText>
        </Pressable>
      )}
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
  load: { alignItems: 'center', justifyContent: 'center', minHeight: Spacing.s48 },
});
