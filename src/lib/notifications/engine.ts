import * as Notifications from 'expo-notifications';
import { AppState, Platform } from 'react-native';

import { computeDigest, DAY_MS } from '@/lib/digest';
import type { GoonEntry } from '@/lib/goon-store';
import * as goonStore from '@/lib/goon-store';
import { toast } from '@/lib/toast';
import { MILESTONE_OFFSETS, templatesFor, templateById } from '@/lib/notifications/content/banks';
import { streakCopyContext, interpolate } from '@/lib/notifications/copy';
import { respectQuietHours } from '@/lib/notifications/eligibility';
import { buildDailyPlan } from '@/lib/notifications/planner';
import * as planStore from '@/lib/notifications/plan-store';
import * as prefsStore from '@/lib/notifications/prefs-store';
import { ensureChannels } from '@/lib/notifications/channels';
import {
  getPermissionSnapshot,
  requestNotificationPermission,
} from '@/lib/notifications/permissions';
import * as scheduler from '@/lib/notifications/scheduler';
import type { FamilyId, PlannedNotification } from '@/lib/notifications/types';
import { FAMILY_CHANNEL } from '@/lib/notifications/types';
import { hashSeed, seededRandom, pickTemplate, limitReminderBudget } from '@/lib/notifications/selection';

const CHAIN_PREFIX = 'chain:';
const MILE_PREFIX = 'mile:';
const PLAN_PREFIX = 'plan:';

let initialized = false;
let replanning: Promise<void> | null = null;
let replanRequested = false;
let pendingLoggedEntry: GoonEntry | null = null;
let appStateSub: { remove: () => void } | null = null;
let receivedSub: Notifications.EventSubscription | null = null;
let responseSub: Notifications.EventSubscription | null = null;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function chooseTemplate(family: FamilyId, seed: string, prefix?: string) {
  const templates = templatesFor(family).filter((template) =>
    !prefix || template.id === prefix || template.id.startsWith(`${prefix}.`)
  );
  return pickTemplate(
    templates,
    planStore.recentTemplateIds(7 * DAY_MS),
    seededRandom(hashSeed([planStore.getSnapshot().installSalt, seed, family]))
  );
}

function chainItem(
  family: FamilyId,
  fireAt: number,
  entryId: string
): PlannedNotification | null {
  const template = chooseTemplate(family, entryId);
  if (!template) return null;
  return {
    clientId: `${CHAIN_PREFIX}${entryId}:${family}`,
    family,
    templateId: template.id,
    title: template.title,
    body: template.body,
    fireAt,
    channelId: FAMILY_CHANNEL[family],
    kind: 'chain',
    meta: { entryId },
  };
}

function buildMilestones(
  lastOccurredAt: number,
  prefs: ReturnType<typeof prefsStore.getSnapshot>,
  now: number,
  longestCompletedGap: number | null
): PlannedNotification[] {
  if (!prefs.enabled || prefs.families.streak_milestone === false) return [];
  const out: PlannedNotification[] = [];

  for (const mile of MILESTONE_OFFSETS) {
    const rawFire = lastOccurredAt + mile.offsetMs;
    if (rawFire <= now) continue;
    const fireAt = respectQuietHours(rawFire, prefs, now);
    if (fireAt == null) continue;

    const useCongrats =
      mile.congrats &&
      longestCompletedGap != null &&
      mile.offsetMs > longestCompletedGap &&
      mile.offsetMs >= 24 * 3_600_000 &&
      prefs.families.congrats !== false;

    const family: FamilyId = useCongrats ? 'congrats' : 'streak_milestone';
    if (prefs.families[family] === false) continue;

    const prefix = useCongrats ? undefined : `streak_milestone.${mile.templateSuffix}`;
    const t = chooseTemplate(family, `${lastOccurredAt}:${mile.templateSuffix}`, prefix);
    if (!t) continue;

    const context = streakCopyContext(lastOccurredAt, fireAt);
    out.push({
      clientId: `${MILE_PREFIX}${lastOccurredAt}:${mile.templateSuffix}`,
      family,
      templateId: t.id,
      title: interpolate(t.title, context),
      body: interpolate(t.body, context),
      fireAt,
      channelId: FAMILY_CHANNEL[family],
      kind: 'milestone',
      meta: { offsetMs: mile.offsetMs },
    });
  }
  return out;
}

function buildChainsForEntry(
  entry: GoonEntry,
  prefs: ReturnType<typeof prefsStore.getSnapshot>,
  now: number
): PlannedNotification[] {
  if (!prefs.enabled || !prefs.chainAfterLog) return [];

  const specs: { family: FamilyId; delayMs: number }[] = [
    { family: 'post_log_encourage', delayMs: 60_000 },
    { family: 'post_log_walk', delayMs: 15 * 60_000 },
    { family: 'post_log_hydrate', delayMs: 60 * 60_000 },
    { family: 'post_log_reset', delayMs: 3 * 60 * 60_000 },
  ];

  const random = seededRandom(hashSeed([entry.id, 'follow-ups']));
  const enabled = specs.filter((spec) => prefs.families[spec.family] !== false);
  // Pick up to two enabled follow-ups; every enabled category gets a chance.
  for (let index = enabled.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [enabled[index], enabled[other]] = [enabled[other], enabled[index]];
  }
  const chosen: PlannedNotification[] = [];
  for (const spec of enabled) {
    if (prefs.families[spec.family] === false) continue;
    const fireAt = respectQuietHours(entry.createdAt + spec.delayMs, prefs, now);
    if (fireAt == null) continue;
    const item = chainItem(spec.family, fireAt, entry.id);
    if (item) chosen.push(item);
  }

  // Cap at 2 chain notifications
  return chosen.slice(0, 2).sort((a, b) => a.fireAt - b.fireAt);
}

async function composeAndApply(entries: GoonEntry[]) {
  if (Platform.OS === 'web') return;

  const prefs = prefsStore.getSnapshot();
  if (!prefs.enabled) {
    await scheduler.applySchedule([]);
    await planStore.setPlanned([]);
    pendingLoggedEntry = null;
    return;
  }

  const permission = await getPermissionSnapshot();
  if (!permission.granted) return;

  const now = Date.now();
  const digest = computeDigest(entries, now);
  const last = entries[0];

  const planned = buildDailyPlan(entries, prefs, now);

  // Preserve existing future chains unless we're about to replace via onGoonLogged
  const loggedEntry = pendingLoggedEntry;
  const existingChains = loggedEntry && loggedEntry.id === last?.id
    ? buildChainsForEntry(loggedEntry, prefs, now)
    : planStore
    .getSnapshot()
    .planned.filter((p) =>
      p.kind === 'chain' && p.fireAt > now && prefs.chainAfterLog &&
      prefs.families[p.family] !== false && p.meta?.entryId === last?.id
    ).flatMap((item) => {
      // Replace old wording on pending follow-ups without moving their delivery time.
      const template = templateById(item.templateId) ?? chooseTemplate(item.family, String(item.meta?.entryId));
      if (!template) return [];
      const fireAt = respectQuietHours(item.fireAt, prefs, now);
      return fireAt == null ? [] : [{ ...item, fireAt, templateId: template.id, title: template.title, body: template.body }];
    });

  const milestones = last
    ? buildMilestones(
        last.occurredAt,
        prefs,
        now,
        digest.longestGapMs
      )
    : [];

  const next = limitReminderBudget([...planned, ...existingChains, ...milestones], prefs.dailyMax, planStore.recentHistory(now));
  const { scheduled, failedCount } = await scheduler.applySchedule(next);
  await planStore.setPlanned(scheduled);
  if (failedCount > 0) throw new Error(`Could not schedule ${failedCount} reminders`);
  if (pendingLoggedEntry === loggedEntry) pendingLoggedEntry = null;
}

export async function replan() {
  if (Platform.OS === 'web') return;
  replanRequested = true;
  if (replanning) return replanning;
  replanning = (async () => {
    try {
      await prefsStore.ensureHydrated();
      await planStore.ensureHydrated();
      await goonStore.ensureHydrated();
      await ensureChannels();
      while (replanRequested) {
        replanRequested = false;
        await composeAndApply(goonStore.getSnapshot());
      }
    } finally {
      replanning = null;
    }
  })();
  return replanning;
}

export async function onGoonLogged(entry: GoonEntry) {
  if (Platform.OS === 'web') return;
  pendingLoggedEntry = entry;
  // Entry changes and Settings changes use one serialized scheduling pipeline.
  await replan();
}

export async function onEntriesChanged() {
  await replan();
}

export async function initNotificationEngine() {
  if (initialized || Platform.OS === 'web') return;
  initialized = true;

  await prefsStore.ensureHydrated();
  await planStore.ensureHydrated();
  await goonStore.ensureHydrated();
  await ensureChannels();
  await planStore.touchAppOpen();

  const prefs = prefsStore.getSnapshot();
  if (prefs.enabled) {
    const snap = await getPermissionSnapshot();
    if (!snap.granted && snap.canAskAgain) {
      await requestNotificationPermission();
    }
  }

  receivedSub = Notifications.addNotificationReceivedListener((notification) => {
    const data = notification.request.content.data;
    const templateId = typeof data?.templateId === 'string' ? data.templateId : '';
    const clientId = typeof data?.clientId === 'string' ? data.clientId : undefined;
    const planned = planStore.getSnapshot().planned.find((item) => item.clientId === clientId);
    const family = typeof data?.family === 'string' ? (data.family as FamilyId) : 'identity';
    if (templateId) {
      void planStore.markFired({ clientId, kind: planned?.kind, templateId, family, firedAt: planned?.fireAt ?? Date.now() })
        .catch((error) => console.warn('Could not save reminder history', error));
    }
  });

  responseSub = Notifications.addNotificationResponseReceivedListener(() => {
    // Opening the app is enough; plan will refresh on foreground
  });

  appStateSub = AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      void planStore.touchAppOpen().catch((error) => console.warn('Could not save app-open time', error));
      void replan().catch((error) => console.warn('Could not refresh reminders', error));
    }
  });

  goonStore.setGoonMutationListener((event) => {
    const update = event.type === 'log' ? onGoonLogged(event.entry) : onEntriesChanged();
    void update.catch(() => toast.error('Reminder update failed. Open Settings and try updating reminders again.'));
  });

  await replan();
}

export function teardownNotificationEngine() {
  goonStore.setGoonMutationListener(null);
  appStateSub?.remove();
  receivedSub?.remove();
  responseSub?.remove();
  appStateSub = null;
  receivedSub = null;
  responseSub = null;
  initialized = false;
}

export async function setEnabledAndReplan(enabled: boolean) {
  await prefsStore.setPrefs({ enabled });
  await replan();
}

export { PLAN_PREFIX, CHAIN_PREFIX, MILE_PREFIX };
