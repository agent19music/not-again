import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { TEMPLATES, MILESTONE_OFFSETS, templatesFor } from '../src/lib/notifications/content/banks.ts';
import { DEFAULT_QUOTES, resolveQuotes } from '../src/lib/notifications/content/quotes.ts';
import { interpolate, streakCopyContext } from '../src/lib/notifications/copy.ts';
import { hourlySlots, limitReminderBudget, pickTemplate, seededRandom } from '../src/lib/notifications/selection.ts';
import { ALL_FAMILIES, FAMILY_CHANNEL, FAMILY_GROUPS, FAMILY_LABELS } from '../src/lib/notifications/types.ts';

const hour = 3_600_000;
const date = (day, h, m = 0) => new Date(2026, 11, day, h, m).getTime();

describe('notification voice inventory', () => {
  it('has a large authored bank, configurable families, and unique stable IDs', () => {
    assert.ok(TEMPLATES.length > 400);
    assert.ok(DEFAULT_QUOTES.length >= 60);
    assert.equal(new Set(TEMPLATES.map((t) => t.id)).size, TEMPLATES.length);
    for (const family of ALL_FAMILIES) {
      assert.ok(templatesFor(family).length, family);
      assert.ok(FAMILY_CHANNEL[family], family);
      assert.ok(FAMILY_LABELS[family], family);
      assert.ok(FAMILY_GROUPS.some((group) => group.families.includes(family)), family);
    }
    assert.ok(templatesFor('dev_checkin').length >= 50);
    assert.ok(templatesFor('dev_banter').length >= 50);
    assert.ok(templatesFor('streak_tease').length >= 40);
  });

  it('renders every built-in message within the notification copy limits', () => {
    const context = {
      ...streakCopyContext(date(1, 0), date(31, 23)),
      quote: DEFAULT_QUOTES.reduce((a, b) => a.length > b.length ? a : b),
    };
    const known = new Set(['hours', 'hourCount', 'streakLabel', 'quote']);
    for (const template of TEMPLATES) {
      for (const [, key] of `${template.title} ${template.body}`.matchAll(/\{(\w+)\}/g)) {
        assert.ok(known.has(key), `${template.id}: unknown placeholder ${key}`);
      }
      assert.ok(interpolate(template.title, context).length <= 40, template.id);
      assert.ok(interpolate(template.body, context).length <= 140, template.id);
    }
  });

  it('keeps the original milestone IDs available for pending notifications', () => {
    for (const { templateSuffix } of MILESTONE_OFFSETS) {
      assert.ok(TEMPLATES.some((t) => t.id === `streak_milestone.${templateSuffix}`));
    }
  });

  it('preserves user-authored reminders, including their own tone', () => {
    assert.deepEqual(resolveQuotes(['  my own ridiculous line  ', '']), ['my own ridiculous line']);
    assert.deepEqual(resolveQuotes([' ', '']), DEFAULT_QUOTES);
  });
});

describe('rotation and delivery copy', () => {
  it('exhausts unseen lines before repeating and handles an empty pool', () => {
    const templates = templatesFor('dev_checkin');
    const used = new Set();
    const random = seededRandom(91);
    for (let i = 0; i < templates.length; i++) {
      const selected = pickTemplate(templates, used, random);
      assert.ok(selected);
      assert.ok(!used.has(selected.id));
      used.add(selected.id);
    }
    assert.ok(pickTemplate(templates, used, random));
    assert.equal(pickTemplate([], used, random), null);
  });

  it('uses the scheduled streak and changes after a new entry', () => {
    const fireAt = date(6, 18);
    assert.equal(streakCopyContext(date(6, 9), fireAt).hourCount, '9 hours');
    assert.equal(streakCopyContext(date(6, 17), fireAt).hourCount, '1 hour');
    assert.deepEqual(streakCopyContext(null, fireAt), {});
    assert.equal(streakCopyContext(fireAt + hour, fireAt).hours, 0);
  });

  it('only offers future whole-hour slots inside the active window', () => {
    assert.deepEqual(hourlySlots(date(6, 7, 30), date(6, 12), date(6, 9, 1)), [date(6, 10), date(6, 11)]);
    assert.deepEqual(hourlySlots(date(6, 7, 30), date(6, 8), date(6, 7, 45)), []);
    assert.deepEqual(hourlySlots(date(6, 8), date(6, 10), date(6, 8)), [date(6, 8), date(6, 9)]);
  });
});

describe('daily reminder budget', () => {
  const item = (id, day, h, kind = 'planned') => ({
    clientId: id, family: 'dev_checkin', templateId: 'dev_checkin.01',
    title: 'Hey dev', body: 'I hope you are shipping something cool.',
    fireAt: date(day, h), channelId: 'care', kind,
  });

  it('counts delivered messages, prioritises follow-ups and budgets each day independently', () => {
    const items = [item('a', 6, 12), item('b', 6, 14), item('follow-up', 6, 16, 'chain'), item('tomorrow', 7, 12)];
    const delivered = [{ clientId: 'past', templateId: 'dev_checkin.02', family: 'dev_checkin', kind: 'planned', firedAt: date(6, 9) }];
    assert.deepEqual(limitReminderBudget(items, 2, delivered).map((n) => n.clientId), ['follow-up', 'tomorrow']);
    assert.equal(items.length, 4, 'does not mutate its input');
  });

  it('leaves milestones separate, but counts daily personal-best messages in the budget', () => {
    const delivered = [{ templateId: 'congrats.01', family: 'congrats', kind: 'planned', firedAt: date(6, 9) }];
    assert.deepEqual(limitReminderBudget([item('a', 6, 12), item('milestone', 6, 18, 'milestone')], 1, delivered).map((n) => n.clientId), ['milestone']);
  });
});
