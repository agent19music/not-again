import type { GoonEntry } from './goon-store';

type Entry = Pick<GoonEntry, 'occurredAt' | 'site' | 'subject'>;
export const DAY = 86_400_000;

export function reviewYears(entries: Entry[], now: number) {
  const years = new Set<number>();
  for (const { occurredAt } of entries) {
    if (occurredAt <= now) years.add(new Date(occurredAt).getFullYear());
  }
  return [...years].sort((a, b) => b - a);
}

/** Bucket by local time, but measure streaks by elapsed time, including DST. */
export function yearReview(entries: Entry[], year: number, now: number) {
  const start = +new Date(year, 0, 1);
  const end = +new Date(year + 1, 0, 1);
  const records = entries.filter(({ occurredAt: t }) => t >= start && t < end && t <= now)
    .sort((a, b) => a.occurredAt - b.occurredAt);
  const weekdays = Array<number>(7).fill(0);
  const hours = Array<number>(24).fill(0);
  const completed: number[] = [];
  records.forEach(({ occurredAt }, i) => {
    const date = new Date(occurredAt);
    weekdays[(date.getDay() + 6) % 7]++;
    hours[date.getHours()]++;
    if (i) completed.push(occurredAt - records[i - 1].occurredAt);
  });

  // Exclude the open interval and both year boundaries from the average.
  completed.sort((a, b) => a - b);
  const n = completed.length;
  const mean = n ? completed.reduce((sum, value) => sum + value, 0) / n : null;
  const median = n ? (completed[Math.floor((n - 1) / 2)] + completed[Math.floor(n / 2)]) / 2 : null;
  const runs = [...completed];
  if (records.length) {
    if (entries.some(e => e.occurredAt < start)) runs.push(records[0].occurredAt - start);
    runs.push(Math.min(end, now) - records[records.length - 1].occurredAt);
  }
  const best = runs.reduce((max, run) => Math.max(max, run), 0);
  const milestone = [7, 3, 1].find(days => best >= days * DAY) ?? 0;
  const repeats = milestone ? runs.filter(run => run >= milestone * DAY).length : 0;
  return { year, records, weekdays, hours, best, milestone, repeats, mean, median };
}

export type Review = ReturnType<typeof yearReview>;

/** Only resolve hostnames and recognized place aliases. Never send free text or people. */
export function faviconDomain(label: string) {
  const name = label.trim().toLowerCase().replace(/^https?:\/\//, '').split(/[/?#]/)[0].replace(/^www\./, '');
  if (name === 'telegram') return 'telegram.org';
  if (name === 'ig') return 'instagram.com';
  if (name === 'yt' || name === 'youtu.be') return 'youtube.com';
  if (name === 'twitter' || name === 'twitter.com') return 'x.com';
  if (/^(reddit|youtube|x|instagram|tiktok|facebook|tumblr|pinterest|twitch|snapchat|threads|onlyfans|fansly|pornhub|xvideos|xhamster|xnxx|redgifs|rule34vault|erome|tnaflix|redtube|youporn|spankbang|tinder|badoo|bumble|discord|patreon)$/.test(name)) {
    return name === 'twitch' ? 'twitch.tv' : name + '.com';
  }
  if (name.length > 253 || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(name)) return null;
  return /\.(local|internal|localhost|home|lan|onion|test|invalid)$/.test(name) ? null : name;
}
