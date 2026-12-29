import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reviewYears, yearReview } from '../src/lib/year-review.ts';

const log = (year, month, day, hour = 12) => ({
  occurredAt: +new Date(year, month - 1, day, hour),
});
const now = +new Date(2026, 11, 31, 20);

test('lists only available local years and skips future logs', () => {
  const entries = [log(2024, 12, 31, 23), log(2026, 1, 1, 0), log(2026, 12, 31, 21), log(2027, 1, 1)];
  assert.deepEqual(reviewYears(entries, now), [2026, 2024]);
  assert.equal(yearReview(entries, 2026, now).count, 1);
  assert.deepEqual(reviewYears([], now), []);
});

test('counts days once, without inferring gaps before or after tracking', () => {
  const entries = [log(2026, 4, 5), log(2026, 4, 5, 23), log(2026, 4, 6)];
  const review = yearReview(entries, 2026, now);
  assert.equal(review.count, 2);
  assert.deepEqual([...review.months[3]], [5, 6]);
  assert.equal(review.gap, undefined);
  assert.equal(yearReview(entries.slice(0, 1), 2026, now).gap, undefined);
});

test('finds the longest bounded stretch across months and a clock change', () => {
  const entries = [log(2026, 3, 12), log(2026, 2, 28, 23), log(2026, 3, 15)];
  assert.deepEqual(yearReview(entries, 2026, now).gap, {
    days: 11, start: new Date(2026, 2, 1), end: new Date(2026, 2, 11),
  });
});

test('includes leap day and excludes adjacent years', () => {
  const entries = [log(2023, 12, 31), log(2024, 2, 28), log(2024, 3, 1), log(2025, 1, 1)];
  const review = yearReview(entries, 2024, now);
  assert.equal(review.count, 2);
  assert.equal(review.gap.days, 1);
  assert.equal(review.gap.start.getDate(), 29);
});
