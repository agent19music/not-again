import type { RankedLabel } from './digest';
import type { Review } from './year-review';

function duration(ms: number | null, days = false) {
  if (ms == null) return '—';
  if (ms < 60000) return ms ? '<1m' : '0m';
  const m = Math.floor(ms / 60000);
  const h = Math.floor(m / 60);
  return [days && h >= 24 && Math.floor(h / 24) + 'd',
    (days ? h % 24 : h) && (days ? h % 24 : h) + 'h', m % 60 && m % 60 + 'm'].filter(Boolean).join(' ');
}

export type Rankings = { sites: RankedLabel[]; people: RankedLabel[] };

function ranking(rows: RankedLabel[], places: boolean, reveal: boolean) {
  return {
    total: rows.length,
    tagged: rows.reduce((sum, row) => sum + row.count, 0),
    rows: rows.slice(0, places ? 3 : 4).map(({ label, count }, i) => ({
      label: reveal ? (places ? label.split(/[?#]/)[0].replace(/^https?:\/\//i, '').split('/')[0] : label)
        : (places ? 'Place ' : 'Person ') + (i + 1),
      count,
    })),
  };
}

// Only the public fields below reach the renderer, including its preview.
export function shareReview(data: Review, ranks: Rankings, showPlaces = false, showPeople = false) {
  const { year, best, mean, median, weekdays, hours, records, repeats, milestone } = data;
  const month = (i: number) => new Date(records[i].occurredAt).toLocaleString('en', { month: 'short' });
  const first = records.length ? month(0) : '';
  const last = records.length ? month(records.length - 1) : '';
  const divisor = best >= 86400000 ? 86400000 : best >= 3600000 ? 3600000 : 60000;
  const unit = divisor === 86400000 ? 'day' : divisor === 3600000 ? 'hour' : 'minute';
  const number = Math.floor(best / divisor);
  return {
    year, period: first === last ? first : first + ' – ' + last,
    number: String(number), unit: unit + (number === 1 ? '' : 's'),
    streak: duration(best, true), average: duration(mean), median: duration(median),
    entries: records.length, days: new Set(records.map(r => new Date(r.occurredAt).toDateString())).size,
    repeats, milestone, weekdays, hours,
    places: ranking(ranks.sites, true, showPlaces), people: ranking(ranks.people, false, showPeople),
  };
}

export type ShareCopy = ReturnType<typeof shareReview>;
