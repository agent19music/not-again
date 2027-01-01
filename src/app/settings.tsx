import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ArrowLeftIcon, TrashIcon } from 'phosphor-react-native';

import SafeText from '@/components/safe-text';
import WidgetSettings from '@/components/widget-settings';
import { Radius, Spacing, Typography } from '@/constants/theme';
import { useNotifPrefs } from '@/hooks/use-notif-prefs';
import { useTheme } from '@/hooks/use-theme';
import {
  DEFAULT_QUOTES,
  FAMILY_GROUPS,
  FAMILY_LABELS,
  openExactAlarmSettings,
  openNotificationSettings,
  replan,
  requestNotificationPermission,
  getPermissionSnapshot,
  scheduleTestInSeconds,
} from '@/lib/notifications';
import * as prefsStore from '@/lib/notifications/prefs-store';
import { toast } from '@/lib/toast';

function minutesToLabel(mins: number) {
  const h = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function Stepper({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  formatValue = String,
  disabled = false,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min: number;
  max: number;
  step?: number;
  formatValue?: (value: number) => string;
  disabled?: boolean;
}) {
  const colors = useTheme();
  return (
    <View style={styles.stepperRow}>
      <SafeText variant="body" style={styles.flex}>{label}</SafeText>
      <View style={styles.stepperControls}>
        <Pressable
          disabled={disabled}
          onPress={() => onChange(Math.max(min, value - step))}
          style={[styles.stepBtn, { backgroundColor: colors.surfaceAlt }]}
          accessibilityLabel={`Decrease ${label}`}>
          <SafeText variant="headline">−</SafeText>
        </Pressable>
        <SafeText variant="label" style={styles.stepValue}>
          {formatValue(value)}
        </SafeText>
        <Pressable
          disabled={disabled}
          onPress={() => onChange(Math.min(max, value + step))}
          style={[styles.stepBtn, { backgroundColor: colors.surfaceAlt }]}
          accessibilityLabel={`Increase ${label}`}>
          <SafeText variant="headline">+</SafeText>
        </Pressable>
      </View>
    </View>
  );
}

export default function SettingsScreen() {
  const colors = useTheme();
  const router = useRouter();
  const prefs = useNotifPrefs();
  const [permissionGranted, setPermissionGranted] = useState<boolean | null>(null);
  const [draftQuote, setDraftQuote] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const working = useRef(false);
  const retryAction = useRef<(() => void) | null>(null);

  const runAction = async (message: string, action: () => Promise<void>) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setActionError(null);
    try {
      await action();
      retryAction.current = null;
    } catch {
      setActionError(message);
      toast.error(message);
      retryAction.current = () => { void runAction(message, action); };
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  const refreshPermission = useCallback(async () => {
    const snap = await getPermissionSnapshot();
    setPermissionGranted(snap.granted);
    return snap.granted;
  }, []);

  useEffect(() => {
    const refresh = () => { void refreshPermission().catch(() => setPermissionGranted(null)); };
    refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => subscription.remove();
  }, [refreshPermission]);

  const patch = (partial: Parameters<typeof prefsStore.setPrefs>[0]) =>
    runAction('Could not update reminders. Try again.', async () => {
      await prefsStore.setPrefs(partial);
      await replan();
    });

  const addQuote = () => {
    const next = draftQuote.trim();
    if (!next) return;
    void runAction('Could not update your reminders. Try again.', async () => {
      const current = prefsStore.getSnapshot().quotes;
      // Retrying a scheduling failure must not add the same reminder twice.
      if (!current.includes(next)) await prefsStore.setQuotes([...current, next]);
      await replan();
      setDraftQuote('');
    });
  };

  const quotes = prefs.quotes.length > 0 ? prefs.quotes : [];
  const permissionLabel =
    permissionGranted == null ? 'Could not check' : permissionGranted ? 'Allowed' : 'Not allowed';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.canGoBack() ? router.back() : router.replace('/')}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={[styles.iconBtn, { backgroundColor: colors.surfaceAlt }]}>
          <ArrowLeftIcon size={20} color={colors.text} />
        </Pressable>
        <SafeText variant="title">Settings</SafeText>
        <View style={styles.iconBtnSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <WidgetSettings />
        {busy ? <SafeText variant="caption" color="textSecondary" accessibilityLiveRegion="polite">Updating…</SafeText> : null}
        {actionError ? (
          <View style={styles.section} accessibilityLiveRegion="polite">
            <SafeText variant="bodySm" color="danger">{actionError}</SafeText>
            <Pressable disabled={busy} onPress={() => retryAction.current?.()} accessibilityRole="button"
              style={[styles.btn, { backgroundColor: colors.surfaceAlt }]}>
              <SafeText variant="label">Try again</SafeText>
            </Pressable>
          </View>
        ) : null}
        <View style={styles.section}>
          <SafeText variant="label" color="textSecondary">
            Notifications
          </SafeText>
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.row}>
              <View style={styles.rowText}>
                <SafeText variant="headline">Send reminders</SafeText>
                <SafeText variant="caption" color="textMuted">
                  Up to {prefs.dailyMax} reminders a day, including follow-ups. Streak milestones are extra.
                </SafeText>
              </View>
              <Switch
                disabled={busy}
                value={prefs.enabled}
                onValueChange={(enabled) => void patch({ enabled })}
                trackColor={{ false: colors.border, true: colors.accentMuted }}
                thumbColor={prefs.enabled ? colors.accent : colors.handle}
              />
            </View>

            <View style={[styles.divider, { backgroundColor: colors.divider }]} />

            <Stepper
              disabled={busy}
              label="Daily reminder limit"
              value={prefs.dailyMax}
              min={3}
              max={5}
              onChange={(dailyMax) => void patch({ dailyMax: dailyMax as 3 | 4 | 5 })}
            />

            <View style={[styles.divider, { backgroundColor: colors.divider }]} />

            <Stepper
              disabled={busy}
              label="Quiet hours start"
              formatValue={minutesToLabel}
              value={prefs.quietStartMinutes}
              min={0}
              max={23 * 60 + 30}
              step={30}
              onChange={(quietStartMinutes) => void patch({ quietStartMinutes })}
            />
            <Stepper
              disabled={busy}
              label="Quiet hours end"
              formatValue={minutesToLabel}
              value={prefs.quietEndMinutes}
              min={0}
              max={23 * 60 + 30}
              step={30}
              onChange={(quietEndMinutes) => void patch({ quietEndMinutes })}
            />

            <View style={[styles.divider, { backgroundColor: colors.divider }]} />

            <View style={styles.row}>
              <View style={styles.rowText}>
                <SafeText variant="headline">Follow up after I log</SafeText>
                <SafeText variant="caption" color="textMuted">
                  Up to two follow-ups from the categories you choose below.
                </SafeText>
              </View>
              <Switch
                disabled={busy}
                value={prefs.chainAfterLog}
                onValueChange={(chainAfterLog) => void patch({ chainAfterLog })}
                trackColor={{ false: colors.border, true: colors.accentMuted }}
                thumbColor={prefs.chainAfterLog ? colors.accent : colors.handle}
              />
            </View>
          </View>
          <SafeText variant="caption" color="textMuted">
            Dev check-ins aim for random daytime hours. Your phone may delay notifications when
            battery saving is on.
          </SafeText>
        </View>

        <View style={styles.section}>
          <SafeText variant="label" color="textSecondary">
            Permissions
          </SafeText>
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {Platform.OS === 'web' ? (
              <SafeText variant="caption" color="textSecondary">Notifications are available in the installed app.</SafeText>
            ) : null}
            <SafeText variant="bodySm" color="textSecondary">
              Status: {permissionLabel}
            </SafeText>
            <Pressable
              disabled={busy}
              onPress={() => void runAction('Could not update notification access. Try again.', async () => {
                await requestNotificationPermission();
                await refreshPermission();
                await replan();
              })}
              style={[styles.btn, { backgroundColor: colors.surfaceAlt }]}>
              <SafeText variant="label">Allow notifications</SafeText>
            </Pressable>
            <Pressable
              disabled={busy}
              onPress={() => void runAction('Could not check notification access. Try again.', async () => { await refreshPermission(); })}
              style={[styles.btn, { backgroundColor: colors.surfaceAlt }]}>
              <SafeText variant="label">Refresh status</SafeText>
            </Pressable>
            <Pressable
              disabled={busy}
              onPress={() => void runAction('Could not open phone settings. Try again.', openNotificationSettings)}
              style={[styles.btn, { backgroundColor: colors.surfaceAlt }]}>
              <SafeText variant="label">Open notification settings</SafeText>
            </Pressable>
            {Platform.OS === 'android' ? <Pressable
              disabled={busy}
              onPress={() => void runAction('Could not open timing settings. Try again.', async () => {
                await prefsStore.setPrefs({ exactAlarmPromptedAt: Date.now() });
                await openExactAlarmSettings();
              })}
              style={[styles.btn, { backgroundColor: colors.surfaceAlt }]}>
              <SafeText variant="label">Open timing settings</SafeText>
            </Pressable> : null}
            <Pressable
              disabled={busy || Platform.OS === 'web'}
              onPress={() => void runAction('Could not schedule a test. Check notification access and try again.', async () => {
                const allowed = await refreshPermission();
                if (!allowed) throw new Error('Notification permission is required');
                const id = await scheduleTestInSeconds(5);
                if (!id) throw new Error('No notification scheduled');
                toast('Test notification scheduled for five seconds from now');
              })}
              style={[styles.btn, { backgroundColor: colors.accent }]}>
              <SafeText variant="label" color="onAccent">
                Send test notification
              </SafeText>
            </Pressable>
          </View>
        </View>

        {FAMILY_GROUPS.map((group) => (
          <View key={group.title} style={styles.section}>
            <SafeText variant="label" color="textSecondary">
              {group.title}
            </SafeText>
            {group.description ? <SafeText variant="caption" color="textSecondary">{group.description}</SafeText> : null}
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              {group.families.map((family, index) => (
                <View key={family}>
                  {index > 0 ? (
                    <View style={[styles.divider, { backgroundColor: colors.divider }]} />
                  ) : null}
                  <View style={styles.row}>
                    <SafeText variant="body" style={styles.flex}>
                      {FAMILY_LABELS[family]}
                    </SafeText>
                    <Switch
                      disabled={busy}
                      value={prefs.families[family] !== false}
                      onValueChange={(enabled) => {
                        void patch({ families: { ...prefs.families, [family]: enabled } });
                      }}
                      trackColor={{ false: colors.border, true: colors.accentMuted }}
                      thumbColor={prefs.families[family] !== false ? colors.accent : colors.handle}
                    />
                  </View>
                </View>
              ))}
            </View>
          </View>
        ))}

        <View style={styles.section}>
          <SafeText variant="label" color="textSecondary">
            My reminders
          </SafeText>
          <SafeText variant="caption" color="textMuted">
            These replace the {DEFAULT_QUOTES.length} built-in quotes. Your other reminder categories stay the same.
          </SafeText>
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <TextInput
              value={draftQuote}
              onChangeText={setDraftQuote}
              placeholder="I hope you are shipping something cool."
              editable={!busy}
              placeholderTextColor={colors.textMuted}
              style={[styles.quoteInput, { color: colors.text, borderColor: colors.border }]}
              onSubmitEditing={addQuote}
              returnKeyType="done"
            />
            <Pressable
              onPress={addQuote}
              disabled={busy || !draftQuote.trim()}
              style={[styles.btn, { backgroundColor: colors.surfaceAlt }]}>
              <SafeText variant="label">Add reminder</SafeText>
            </Pressable>

            {quotes.length === 0 ? (
              <SafeText variant="caption" color="textMuted">
                Using the built-in quotes. Add one above to use your own instead.
              </SafeText>
            ) : (
              quotes.map((q, i) => (
                <View key={`${q}-${i}`} style={styles.quoteRow}>
                  <SafeText variant="bodySm" style={styles.flex}>
                    {q}
                  </SafeText>
                  <Pressable
                    disabled={busy}
                    onPress={() => void runAction('Could not remove this reminder. Try again.', async () => {
                      const current = prefsStore.getSnapshot().quotes;
                      await prefsStore.setQuotes(current.filter((line) => line !== q));
                      await replan();
                    })}
                    hitSlop={8}
                    accessibilityLabel="Delete reminder">
                    <TrashIcon size={18} color={colors.textMuted} />
                  </Pressable>
                </View>
              ))
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.s20,
    paddingVertical: Spacing.s12,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnSpacer: { width: 40, height: 40 },
  content: {
    padding: Spacing.s20,
    gap: Spacing.s24,
    paddingBottom: Spacing.s80,
  },
  section: { gap: Spacing.s8 },
  card: {
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.s16,
    gap: Spacing.s12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.s12,
  },
  rowText: { flex: 1, gap: 2 },
  flex: { flex: 1 },
  divider: { height: StyleSheet.hairlineWidth, alignSelf: 'stretch' },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.s12,
  },
  stepperControls: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s8 },
  stepBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: { minWidth: 52, textAlign: 'center' },
  btn: {
    borderRadius: Radius.sm,
    paddingVertical: Spacing.s12,
    paddingHorizontal: Spacing.s16,
    alignItems: 'center',
  },
  quoteInput: {
    ...Typography.body,
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.s12,
    paddingVertical: Spacing.s12,
    minHeight: 48,
  },
  quoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.s12,
  },
});
