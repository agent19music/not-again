import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rankLabels } from '../src/lib/digest.ts';
import { shareReview } from '../src/lib/share-review.ts';
import { yearReview, DAY } from '../src/lib/year-review.ts';

const start = +new Date(2026, 7, 2);
const review = yearReview([
  { occurredAt: start, site: 'example.com', subject: 'Alex' },
  { occurredAt: start + 9 * DAY, site: 'https://secret.example/path?token', subject: 'Sam' },
  { occurredAt: start + 12 * DAY, site: 'example.com', subject: 'Alex' },
], 2026, start + 20 * DAY);
const ranks = {
  sites: rankLabels(review.records.map(r => r.site)),
  people: rankLabels(review.records.map(r => r.subject)),
};

test('the full poster includes both distributions and anonymous rankings', () => {
  const copy = shareReview(review, ranks);
  assert.equal(copy.year, 2026);
  assert.equal(copy.streak, '9d');
  assert.equal(copy.repeats, 2);
  assert.equal(copy.milestone, 7);
  assert.equal(copy.entries, 3);
  assert.equal(copy.days, 3);
  assert.equal(copy.period, 'Aug');
  assert.equal(copy.average, '144h');
  assert.equal(copy.median, '144h');
  assert.deepEqual(copy.weekdays, review.weekdays);
  assert.deepEqual(copy.hours, review.hours);
  assert.equal(copy.places.rows[0].count, 2);
  assert.equal(copy.people.rows[0].count, 2);
  assert.doesNotMatch(JSON.stringify(copy), /example|Alex|Sam|secret/i);
});

test('names require separate choices and URL paths are stripped', () => {
  const places = shareReview(review, ranks, true);
  assert.equal(places.places.rows[1].label, 'secret.example');
  assert.doesNotMatch(JSON.stringify(places), /path|token|Alex|Sam/i);
  const people = shareReview(review, ranks, false, true);
  assert.equal(people.people.rows[0].label, 'Alex');
  assert.doesNotMatch(JSON.stringify(people), /example|secret/i);
});

test('one entry has no completed intervals', () => {
  const copy = shareReview(yearReview([{ occurredAt: start }], 2026, start), { sites: [], people: [] });
  assert.equal(copy.average, '—');
  assert.equal(copy.median, '—');
  assert.equal(copy.places.total, 0);
});
