import { computeDigest, startOfDay, DAY_MS } from '@/lib/digest';
import type { GoonEntry } from '@/lib/goon-store';
import { templatesFor } from '@/lib/notifications/content/banks';
import { resolveQuotes } from '@/lib/notifications/content/quotes';
import { streakCopyContext, interpolate } from '@/lib/notifications/copy';
import {
  buildDayWindows,
  isFamilyEligible,
  isInQuietHours,
  riskHours,
  type EligibilityContext,
} from '@/lib/notifications/eligibility';
import * as planStore from '@/lib/notifications/plan-store';
import type {
  FamilyId,
  NotifPrefs,
  PlannedNotification,
  Template,
} from '@/lib/notifications/types';
import { FAMILY_CHANNEL } from '@/lib/notifications/types';
import { hashSeed, seededRandom, pickTemplate, hourlySlots } from '@/lib/notifications/selection';

const WEEK_MS = 7 * DAY_MS;
const MIN_SPACING_MS = 90 * 60_000;

const PLANNED_FAMILIES: FamilyId[] = [
  'morning_checkin',
  'midday_anchor',
  'evening_winddown',
  'comeback',
  'urge_surf',
  'pattern_mirror',
  'quote',
  'absence_nudge',
  'weekly_digest_tease',
  'congrats',
  'hydrate_standalone',
  'move_standalone',
  'identity',
  'dev_checkin',
  'dev_banter',
  'streak_tease',
];

const FAMILY_WEIGHT: Partial<Record<FamilyId, number>> = {
  morning_checkin: 3,
  midday_anchor: 3,
  evening_winddown: 3,
  comeback: 4,
  urge_surf: 3,
  pattern_mirror: 2,
  quote: 3,
  absence_nudge: 2,
  weekly_digest_tease: 2,
  congrats: 1,
  hydrate_standalone: 2,
  move_standalone: 2,
  identity: 2,
  dev_checkin: 8,
  dev_banter: 5,
  streak_tease: 5,
};

function dayKey(ts: number) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function slotForFamily(
  family: FamilyId,
  windows: ReturnType<typeof buildDayWindows>,
  random: () => number,
  entries: GoonEntry[],
  now: number,
  existingTimes: number[]
): number | null {
  const jitter = (range: [number, number]) => {
    const [a, b] = range;
    if (b <= a) return a;
    return a + random() * (b - a);
  };

  switch (family) {
    case 'dev_checkin':
    case 'dev_banter': {
      const slots = hourlySlots(windows.daytime[0], windows.daytime[1], now + 60_000)
        .filter((time) => fitsSpacing(time, existingTimes));
      return slots.length ? slots[Math.floor(random() * slots.length)] : null;
    }
    case 'morning_checkin':
    case 'comeback':
      return jitter(windows.morning);
    case 'midday_anchor':
      return jitter(windows.midday);
    case 'evening_winddown':
      return jitter(windows.evening);
    case 'urge_surf': {
      const hours = riskHours(entries);
      if (hours.length === 0) return null;
      const hour = hours[Math.floor(random() * hours.length)];
      const base = windows.dayStart + hour * 3_600_000 + random() * 40 * 60_000;
      if (base < windows.daytime[0] || base > windows.daytime[1]) {
        return jitter(windows.daytime);
      }
      return base;
    }
    case 'weekly_digest_tease': {
      const day = new Date(windows.dayStart).getDay();
      if (day === 0) return jitter(windows.evening);
      return jitter(windows.morning);
    }
    case 'absence_nudge':
      return jitter(windows.midday);
    default:
      return jitter(windows.daytime);
  }
}

function buildCopy(
  template: Template,
  entries: GoonEntry[],
  prefs: NotifPrefs,
  fireAt: number,
  random: () => number
) {
  const digest = computeDigest(entries, fireAt);
  const last = entries[0];
  const quotes = resolveQuotes(prefs.quotes);
  const quote = quotes[Math.floor(random() * quotes.length)] ?? quotes[0];
  const ctx = {
    ...streakCopyContext(last?.occurredAt ?? null, fireAt),
    site: digest.thisWeek.topSites[0]?.label ?? last?.site ?? '',
    subject: digest.thisWeek.topSubjects[0]?.label ?? last?.subject ?? '',
    count: digest.thisWeek.count,
    quote,
  };
  return {
    title: interpolate(template.title, ctx).slice(0, 40),
    body: interpolate(template.body, ctx).slice(0, 140),
  };
}

function fitsSpacing(fireAt: number, existing: number[]): boolean {
  return existing.every((t) => Math.abs(t - fireAt) >= MIN_SPACING_MS);
}

function planOneDay(
  dayStart: number,
  entries: GoonEntry[],
  prefs: NotifPrefs,
  installSalt: string,
  now: number,
  lastAppOpenAt: number,
  forbidden: Set<string>
): PlannedNotification[] {
  const windows = buildDayWindows(dayStart, prefs);
  const random = seededRandom(hashSeed([installSalt, dayKey(dayStart), 'plan']));
  const usedFamilies = new Set<FamilyId>();

  const ctx: EligibilityContext = { now: Math.max(now, dayStart), entries, prefs, lastAppOpenAt };
  const deliveredToday = planStore.recentHistory(now).filter((item) =>
    item.firedAt >= dayStart && item.firedAt < dayStart + DAY_MS
  );
  const deliveredFamilies = new Set(deliveredToday.filter((item) =>
    item.kind === 'planned' || item.clientId?.startsWith('plan:')
  ).map((item) => item.family));
  const eligible = PLANNED_FAMILIES.filter((family) =>
    !deliveredFamilies.has(family) && isFamilyEligible(family, ctx)
  );

  const target = Math.min(
    prefs.dailyMax,
    Math.max(prefs.dailyMin, Math.round(prefs.dailyMin + random() * (prefs.dailyMax - prefs.dailyMin)))
  );

  const picked: FamilyId[] = [];
  const pool = [...eligible];

  while (picked.length < target && pool.length > 0) {
    const total = pool.reduce((sum, f) => sum + (FAMILY_WEIGHT[f] ?? 1), 0);
    let r = random() * total;
    let choice = pool[0];
    for (const f of pool) {
      r -= FAMILY_WEIGHT[f] ?? 1;
      if (r <= 0) {
        choice = f;
        break;
      }
    }
    picked.push(choice);
    // remove family so no duplicates in day
    const idx = pool.indexOf(choice);
    if (idx >= 0) pool.splice(idx, 1);
  }

  const fireTimes: number[] = deliveredToday.map((item) => item.firedAt);
  const out: PlannedNotification[] = [];

  for (const family of picked) {
    if (usedFamilies.has(family)) continue;
    const template = pickTemplate(templatesFor(family), forbidden, random);
    if (!template) continue;

    let fireAt = slotForFamily(family, windows, random, entries, now, fireTimes);
    if (fireAt == null) continue;

    // push forward if too soon / clash
    let guard = 0;
    while (
      guard < 8 &&
      (fireAt < now + 60_000 || !fitsSpacing(fireAt, fireTimes) || fireAt >= windows.daytime[1])
    ) {
      fireAt += MIN_SPACING_MS * 0.5;
      guard += 1;
    }
    if (fireAt < now + 60_000 || fireAt >= windows.daytime[1]) continue;
    if (!fitsSpacing(fireAt, fireTimes) || isInQuietHours(fireAt, prefs)) continue;

    const copy = buildCopy(template, entries, prefs, fireAt, random);
    const clientId = `plan:${dayKey(dayStart)}:${family}`;
    out.push({
      clientId,
      family,
      templateId: template.id,
      title: copy.title,
      body: copy.body,
      fireAt: Math.floor(fireAt),
      channelId: FAMILY_CHANNEL[family],
      kind: 'planned',
    });
    fireTimes.push(fireAt);
    usedFamilies.add(family);
    forbidden.add(template.id);
  }

  return out;
}

/** Build planned notifications for today + tomorrow (excluding chain/milestone kinds). */
export function buildDailyPlan(
  entries: GoonEntry[],
  prefs: NotifPrefs,
  now = Date.now()
): PlannedNotification[] {
  if (!prefs.enabled) return [];
  const salt = planStore.getSnapshot().installSalt;
  const lastAppOpenAt = planStore.getSnapshot().lastAppOpenAt;
  const today = startOfDay(now);
  const tomorrow = today + DAY_MS;
  const forbidden = planStore.recentTemplateIds(WEEK_MS, now);
  return [
    ...planOneDay(today, entries, prefs, salt, now, lastAppOpenAt, forbidden),
    ...planOneDay(tomorrow, entries, prefs, salt, now, lastAppOpenAt, forbidden),
  ];
}

export function countPlannedForDay(
  planned: PlannedNotification[],
  dayStart: number
): number {
  const end = dayStart + DAY_MS;
  return planned.filter((p) => p.fireAt >= dayStart && p.fireAt < end && p.kind !== 'test').length;
}
