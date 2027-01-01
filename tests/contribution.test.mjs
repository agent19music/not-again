import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildContributionGrid,
  contributionLevel,
  countByLocalDay,
  gridRangeForPeriod,
  localYmd,
} from '../src/lib/contribution.ts';
import { monthRange, startOfWeek, yearRange } from '../src/lib/digest.ts';

const at = (y, m, d, h = 12) => new Date(y, m, d, h, 0, 0, 0).getTime();

describe('localYmd', () => {
  it('formats a local calendar day', () => {
    assert.equal(localYmd(at(2026, 3, 30)), '2026-04-30');
  });
});

describe('countByLocalDay', () => {
  it('buckets several logs on the same local day', () => {
    const map = countByLocalDay([
      { occurredAt: at(2026, 3, 30, 8) },
      { occurredAt: at(2026, 3, 30, 22) },
      { occurredAt: at(2026, 3, 29, 23) },
    ]);
    assert.equal(map.get('2026-04-30'), 2);
    assert.equal(map.get('2026-04-29'), 1);
  });
});

describe('contributionLevel', () => {
  it('is empty when there is nothing to scale', () => {
    assert.equal(contributionLevel(0, 4), 0);
    assert.equal(contributionLevel(2, 0), 0);
  });
  it('maps a single hit to the first filled bin', () => {
    assert.equal(contributionLevel(1, 1), 4);
  });
  it('spreads counts across four bins', () => {
    assert.equal(contributionLevel(1, 4), 1);
    assert.equal(contributionLevel(2, 4), 2);
    assert.equal(contributionLevel(3, 4), 3);
    assert.equal(contributionLevel(4, 4), 4);
  });
});

describe('buildContributionGrid', () => {
  it('pads a month to Monday-start weeks', () => {
    const now = at(2026, 3, 15);
    const range = monthRange(now);
    const counts = countByLocalDay([
      { occurredAt: at(2026, 3, 1) },
      { occurredAt: at(2026, 3, 1, 18) },
      { occurredAt: at(2026, 3, 30) },
    ]);
    const grid = buildContributionGrid(range, counts);
    assert.equal(grid.total, 3);
    assert.equal(grid.max, 2);
    assert.ok(grid.weeks.length >= 5);
    assert.equal(grid.weeks[0].length, 7);
    assert.equal(startOfWeek(range.start), grid.weeks[0][0].ts);
    const first = grid.weeks.flat().find((day) => day?.date === '2026-04-01');
    assert.equal(first.count, 2);
    assert.equal(first.level, 4);
    const empty = grid.weeks.flat().find((day) => day?.date === '2026-04-02');
    assert.equal(empty.count, 0);
    assert.equal(empty.level, 0);
    assert.equal(empty.inRange, true);
  });

  it('covers a full calendar year in week columns', () => {
    const now = at(2026, 6, 4);
    const range = yearRange(now);
    const grid = buildContributionGrid(range, new Map());
    const days = grid.weeks.flat().filter((day) => day?.inRange);
    assert.equal(days.length, 365);
    assert.ok(grid.months.some((month) => month.label === 'Jan'));
    assert.ok(grid.months.some((month) => month.label === 'Dec'));
  });
});

describe('gridRangeForPeriod', () => {
  it('uses the calendar month and year, and a trailing year for all time', () => {
    const now = at(2026, 3, 15);
    const month = gridRangeForPeriod('month', [], now);
    const year = gridRangeForPeriod('year', [], now);
    const all = gridRangeForPeriod('all', [], now);
    assert.equal(localYmd(month.start), '2026-04-01');
    assert.equal(localYmd(year.start), '2026-01-01');
    assert.equal(all.end - all.start, 53 * 7 * 24 * 60 * 60 * 1000);
  });
});
