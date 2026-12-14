import type { PeriodKey, WeekRange } from './digest';
import type { GoonEntry } from './goon-store';

function startOfDay(ts: number) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function startOfWeek(ts: number) {
  const d = new Date(startOfDay(ts));
  const day = d.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + mondayOffset);
  return d.getTime();
}

export const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export type ContributionLevel = 0 | 1 | 2 | 3 | 4;

export type ContributionDay = {
  date: string;
  ts: number;
  count: number;
  level: ContributionLevel;
  inRange: boolean;
};

export type ContributionWeek = (ContributionDay | null)[];

export type MonthLabel = { weekIndex: number; label: string };

export type ContributionGrid = {
  weeks: ContributionWeek[];
  months: MonthLabel[];
  max: number;
  total: number;
};

/** Local calendar day as YYYY-MM-DD. */
export function localYmd(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function countByLocalDay(entries: Pick<GoonEntry, 'occurredAt'>[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const entry of entries) {
    const key = localYmd(entry.occurredAt);
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return map;
}

/** GitHub-style 0–4 scale: empty is 0, otherwise ceil of count/max into four bins. */
export function contributionLevel(count: number, max: number): ContributionLevel {
  if (count <= 0 || max <= 0) return 0;
  return Math.min(4, Math.max(1, Math.ceil((count / max) * 4))) as ContributionLevel;
}

function addCalendarDays(ts: number, days: number) {
  const d = new Date(ts);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

function eachLocalDay(startInclusive: number, endExclusive: number): number[] {
  const days: number[] = [];
  let ts = startOfDay(startInclusive);
  const end = startOfDay(endExclusive);
  while (ts < end) {
    days.push(ts);
    ts = addCalendarDays(ts, 1);
  }
  return days;
}

export function buildContributionGrid(
  range: WeekRange,
  counts: Map<string, number>
): ContributionGrid {
  const first = startOfDay(range.start);
  const last = startOfDay(range.end - 1);
  const firstKey = localYmd(first);
  const lastKey = localYmd(last);
  const paddedStart = startOfWeek(first);
  const paddedEnd = addCalendarDays(startOfWeek(last), 7);

  const inRangeCounts: number[] = [];
  for (const ts of eachLocalDay(first, addCalendarDays(last, 1))) {
    const count = counts.get(localYmd(ts)) ?? 0;
    if (count > 0) inRangeCounts.push(count);
  }
  const max = inRangeCounts.length > 0 ? Math.max(...inRangeCounts) : 0;

  const weeks: ContributionWeek[] = [];
  let week: ContributionWeek = [];
  let total = 0;

  for (const ts of eachLocalDay(paddedStart, paddedEnd)) {
    const key = localYmd(ts);
    const inRange = key >= firstKey && key <= lastKey;
    const count = inRange ? (counts.get(key) ?? 0) : 0;
    if (inRange) total += count;
    week.push({
      date: key,
      ts,
      count,
      level: inRange ? contributionLevel(count, max) : 0,
      inRange,
    });
    if (week.length === 7) {
      weeks.push(week);
      week = [];
    }
  }

  const months: MonthLabel[] = [];
  let lastMonth = -1;
  let lastMonthWeek = -8;
  for (let i = 0; i < weeks.length; i += 1) {
    const firstInRange = weeks[i].find((day) => day?.inRange) ?? weeks[i].find(Boolean);
    if (!firstInRange) continue;
    const month = new Date(firstInRange.ts).getMonth();
    if (month !== lastMonth && i - lastMonthWeek >= 2) {
      months.push({ weekIndex: i, label: MONTH_LABELS[month] });
      lastMonth = month;
      lastMonthWeek = i;
    } else if (month !== lastMonth) {
      lastMonth = month;
    }
  }

  return { weeks, months, max, total };
}

/** Trailing 53 weeks ending this week — the GitHub profile shape. */
export function trailingYearRange(now: number): WeekRange {
  const thisWeek = startOfWeek(now);
  return { start: addCalendarDays(thisWeek, -52 * 7), end: addCalendarDays(thisWeek, 7) };
}

export function gridRangeForPeriod(period: PeriodKey, _entries: GoonEntry[], now: number): WeekRange {
  if (period === 'month') {
    const d = new Date(now);
    return {
      start: new Date(d.getFullYear(), d.getMonth(), 1).getTime(),
      end: new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime(),
    };
  }
  if (period === 'year') {
    const d = new Date(now);
    return {
      start: new Date(d.getFullYear(), 0, 1).getTime(),
      end: new Date(d.getFullYear() + 1, 0, 1).getTime(),
    };
  }
  if (period === 'all') {
    return trailingYearRange(now);
  }
  const weekStart = startOfWeek(now);
  return { start: weekStart, end: addCalendarDays(weekStart, 7) };
}

export function formatContributionCaption(day: ContributionDay): string {
  const when = new Date(day.ts).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  if (day.count === 0) return `Nothing on ${when}`;
  return `${day.count} on ${when}`;
}
