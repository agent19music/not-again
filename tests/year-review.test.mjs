import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reviewYears, yearReview, DAY, faviconDomain } from '../src/lib/year-review.ts';

const start = +new Date(2026, 0, 1);
const at = day => ({ occurredAt: start + day * DAY });

test('filters future logs and groups local calendar years', () => {
  const logs = [at(-1), at(0), at(1), at(400)];
  assert.deepEqual(reviewYears(logs, start), [2026, 2025]);
  assert.equal(yearReview(logs, 2026, start).records.length, 1);
  assert.deepEqual(reviewYears([], start), []);
});

test('average and median include same-day logs but exclude the current run', () => {
  const review = yearReview([7, 0, 0.5, 2].map(at), 2026, at(16).occurredAt);
  assert.equal(review.mean, 7 * DAY / 3);
  assert.equal(review.median, 1.5 * DAY);
  assert.equal(review.best, 9 * DAY);
  assert.equal(review.repeats, 1);
  assert.equal(review.hours[12], 1);
  assert.equal(review.weekdays[3], 3);
});

test('counts separate week-long runs once each and handles even samples', () => {
  const review = yearReview([0, 14, 22].map(at), 2026, at(29).occurredAt);
  assert.equal(review.repeats, 3);
  assert.equal(review.median, 11 * DAY);
  assert.equal(review.milestone, 7);
});

test('no invented streak before tracking, calendar cutoff or fake averages', () => {
  const one = yearReview([at(364)], 2026, at(370).occurredAt);
  assert.equal(one.best, +new Date(2027, 0, 1) - at(364).occurredAt);
  assert.equal(one.mean, null);
  assert.equal(one.median, null);
  assert.equal(yearReview([at(-3), at(8)], 2026, at(9).occurredAt).best, 8 * DAY);
  assert.equal(yearReview([], 2026, start).best, 0);
});

test('favicon lookup strips paths and rejects private labels and credentials', () => {
  assert.equal(faviconDomain('https://WWW.Example.com/private?q=test'), 'example.com');
  assert.equal(faviconDomain('Reddit'), 'reddit.com');
  assert.equal(faviconDomain('IG'), 'instagram.com');
  assert.equal(faviconDomain('youtu.be/watch'), 'youtube.com');
  assert.equal(faviconDomain('telegram'), 'telegram.org');
  for (const label of ['private tag', '192.168.1.1', 'user@site.com', 'a.local', 'localhost']) {
    assert.equal(faviconDomain(label), null);
  }
});
