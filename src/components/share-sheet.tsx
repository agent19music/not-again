import * as Sharing from 'expo-sharing';
import { useMemo, useRef, useState } from 'react';
import { Modal, PixelRatio, Pressable, ScrollView, StyleSheet, Switch, View, useWindowDimensions } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SHARE_SIZES, ShareCard, type ShareFormat } from '@/components/share-card';
import SafeText from '@/components/safe-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { shareReview, type Rankings } from '@/lib/share-review';
import { toast } from '@/lib/toast';
import type { Review } from '@/lib/year-review';

export function ShareSheet({ data, sites, people, close }: Rankings & { data: Review; close: () => void }) {
  const colors = useTheme();
  const [places, setPlaces] = useState(false);
  const [names, setNames] = useState(false);
  const { width, height } = useWindowDimensions();
  const copy = useMemo(() => shareReview(data, { sites, people }, places, names), [data, sites, people, places, names]);
  const [format, setFormat] = useState<ShareFormat>('story');
  const [cardScheme, setCardScheme] = useState<'light' | 'dark'>('dark');
  const [busy, setBusy] = useState(false);
  const card = useRef<React.ComponentRef<typeof View>>(null);
  const ratio = PixelRatio.get();
  const target = SHARE_SIZES[format];
  const layout = { width: target.width / ratio, height: target.height / ratio };
  const previewScale = Math.min((width - 48) / layout.width, Math.max(245, height - 350) / layout.height);

  async function share() {
    if (busy) return;
    setBusy(true);
    try {
      if (!await Sharing.isAvailableAsync()) {
        toast.error('Sharing is not available on this device.');
        return;
      }
      const uri = await captureRef(card.current, {
        result: 'tmpfile',
        format: 'png',
        quality: 1,
      });
      await Sharing.shareAsync(uri.startsWith('file:') ? uri : 'file://' + uri, {
        mimeType: 'image/png',
        UTI: 'public.png',
        dialogTitle: 'Share Year in Review',
      });
    } catch {
      toast.error('Could not share this card. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible onRequestClose={close} presentationStyle="fullScreen">
      <SafeAreaView edges={{ top: 'maximum', bottom: 'maximum', left: 'additive', right: 'additive' }}
        style={[styles.fill, { backgroundColor: colors.background }]}>
        <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
        <View style={styles.header}>
          <SafeText variant="headline">Share your year</SafeText>
          <Pressable accessibilityRole="button" onPress={close} style={styles.link}>
            <SafeText variant="reviewBody" color="textSecondary">Close</SafeText>
          </Pressable>
        </View>
        <View style={styles.choices}>
          {(['story', 'post'] as const).map(item => (
            <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: format === item }}
              onPress={() => setFormat(item)}
              style={[styles.choice, { backgroundColor: format === item ? colors.accentSoft : colors.surfaceAlt }]}>
              <SafeText variant="label" color={format === item ? 'accentSoftText' : 'textSecondary'}>
                {item === 'story' ? 'Story' : 'Post'}
              </SafeText>
            </Pressable>
          ))}
          {(['light', 'dark'] as const).map(item => (
            <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: cardScheme === item }}
              onPress={() => setCardScheme(item)}
              style={[styles.choice, { backgroundColor: cardScheme === item ? colors.accentSoft : colors.surfaceAlt }]}>
              <SafeText variant="label" color={cardScheme === item ? 'accentSoftText' : 'textSecondary'}>
                {item === 'light' ? 'Light' : 'Dark'}
              </SafeText>
            </Pressable>
          ))}
        </View>
        <View style={styles.preview}>
          <View testID="poster-preview" style={{ width: layout.width * previewScale,
            height: layout.height * previewScale, alignItems: 'center', justifyContent: 'center' }}>
            <View collapsable={false} style={[layout, { transform: [{ scale: previewScale }] }]}>
              <View ref={card} collapsable={false} style={layout}>
                <ShareCard format={format} copy={copy} scheme={cardScheme} scale={1 / ratio} />
              </View>
            </View>
          </View>
        </View>
        {!!sites.length && <View style={styles.toggle}>
          <SafeText>Include place names</SafeText>
          <Switch accessibilityLabel="Include place names" value={places} onValueChange={setPlaces} />
        </View>}
        {!!people.length && <View style={styles.toggle}>
          <SafeText>Include people’s names</SafeText>
          <Switch accessibilityLabel="Include people’s names" value={names} onValueChange={setNames} />
        </View>}
        </ScrollView>
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" disabled={busy}
            style={({ pressed }) => [styles.primary, { backgroundColor: colors.neutralFill, opacity: pressed || busy ? .8 : 1 }]}
            onPress={() => { void share(); }}>
            <SafeText variant="headline" color="onNeutralFill">{busy ? 'Preparing' : 'Share image'}</SafeText>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.s24, height: Spacing.s64 },
  link: { minHeight: Spacing.s48, minWidth: Spacing.s48, alignItems: 'center', justifyContent: 'center' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.s8, paddingHorizontal: Spacing.s24 },
  choice: { borderRadius: Radius.pill, paddingVertical: Spacing.s8, paddingHorizontal: Spacing.s12, minHeight: Spacing.s40, justifyContent: 'center' },
  preview: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: Spacing.s16 },
  toggle: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 48, paddingHorizontal: Spacing.s24 },
  actions: { paddingHorizontal: Spacing.s24, paddingBottom: Spacing.s12 },
  primary: { alignItems: 'center', justifyContent: 'center', minHeight: 56, borderRadius: Radius.pill },
});
