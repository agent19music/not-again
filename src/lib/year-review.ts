import type { GoonEntry } from './goon-store';

type Gap = { days: number; start: Date; end: Date };

export function reviewYears(entries: Pick<GoonEntry, 'occurredAt'>[], now: number) {
  const years = new Set<number>();
  for (const { occurredAt } of entries) {
    if (occurredAt <= now) years.add(new Date(occurredAt).getFullYear());
  }
  return [...years].sort((a, b) => b - a);
}

/** Walk local calendar dates so daylight saving changes don't add or remove days. */
export function yearReview(entries: Pick<GoonEntry, 'occurredAt'>[], year: number, now: number) {
  const months = Array.from({ length: 12 }, () => new Set<number>());
  for (const { occurredAt } of entries) {
    const date = new Date(occurredAt);
    if (occurredAt <= now && date.getFullYear() === year) {
      months[date.getMonth()].add(date.getDate());
    }
  }

  let count = 0;
  let gap: Gap | undefined;
  let pending: Gap | undefined;
  // Only describe a gap when there's an entry on both sides.
  for (const day = new Date(year, 0, 1); day.getFullYear() === year && +day <= now;
    day.setDate(day.getDate() + 1)) {
    if (months[day.getMonth()].has(day.getDate())) {
      count++;
      if (pending && pending.days > (gap?.days ?? 0)) gap = pending;
      pending = undefined;
    } else if (count) {
      pending ??= { days: 0, start: new Date(day), end: new Date(day) };
      pending.days++;
      pending.end = new Date(day);
    }
  }
  return { months, count, gap };
}
