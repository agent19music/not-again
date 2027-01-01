import type { FiredRecord, PlannedNotification, Template } from './types';

export function hashSeed(parts: string[]): number {
  let hash = 2166136261;
  for (const character of parts.join('|')) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function seededRandom(seed: number) {
  let value = seed;
  return () => {
    value |= 0;
    value = (value + 0x6d2b79f5) | 0;
    let mixed = Math.imul(value ^ (value >>> 15), 1 | value);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** Exhaust unseen lines before allowing a repeat. Empty categories stay silent. */
export function pickTemplate(
  templates: Template[],
  used: Set<string>,
  random: () => number
): Template | null {
  const unseen = templates.filter((template) => !used.has(template.id));
  const pool = unseen.length > 0 ? unseen : templates;
  if (pool.length === 0) return null;
  const total = pool.reduce((sum, template) => sum + (template.weight ?? 1), 0);
  let target = random() * total;
  for (const template of pool) {
    target -= template.weight ?? 1;
    if (target < 0) return template;
  }
  return pool[pool.length - 1];
}

/** Local wall-clock hours, strictly before quiet hours and after the lead time. */
export function hourlySlots(start: number, end: number, earliest: number): number[] {
  const slot = new Date(Math.max(start, earliest));
  const roundUp = slot.getMinutes() !== 0 || slot.getSeconds() !== 0 || slot.getMilliseconds() !== 0;
  slot.setMinutes(0, 0, 0);
  if (roundUp) slot.setHours(slot.getHours() + 1);
  const slots: number[] = [];
  while (slot.getTime() < end) {
    slots.push(slot.getTime());
    slot.setHours(slot.getHours() + 1);
  }
  return slots;
}

/** Include delivered reminders in the cap; milestone and test notifications are separate. */
export function limitReminderBudget(
  items: PlannedNotification[], dailyMax: number, history: FiredRecord[]
): PlannedNotification[] {
  const dayKey = (timestamp: number) => {
    const date = new Date(timestamp);
    date.setHours(0, 0, 0, 0);
    return date.getTime();
  };
  const counts = new Map<number, number>();
  for (const record of history) {
    if (record.kind === 'milestone' || record.kind === 'test' ||
        (!record.kind && (record.family === 'streak_milestone' || record.family === 'congrats'))) continue;
    const day = dayKey(record.firedAt);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  const priority = (item: PlannedNotification) => item.kind === 'chain' ? 0 : 1;
  return items.slice().sort((a, b) => priority(a) - priority(b) || a.fireAt - b.fireAt)
    .filter((item) => {
      if (item.kind === 'milestone' || item.kind === 'test') return true;
      const day = dayKey(item.fireAt);
      const count = counts.get(day) ?? 0;
      if (count >= dailyMax) return false;
      counts.set(day, count + 1);
      return true;
    }).sort((a, b) => a.fireAt - b.fireAt);
}
