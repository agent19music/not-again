import { rankLabels } from './digest';
import type { Review } from './year-review';

const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const hour = (n: number) => ((n % 12) || 12) + (n % 24 < 12 ? ' am' : ' pm');
const plural = (n: number, word: string) => n + ' ' + word + (n === 1 ? '' : 's');
const entries = (n: number) => n === 1 ? '1 entry' : n + ' entries';

function duration(ms: number, days: boolean) {
  const minutes = Math.floor(ms / 60000);
  const h = Math.floor(minutes / 60);
  return [
    days && h >= 24 && plural(Math.floor(h / 24), 'day'),
    (days ? h % 24 : h) && plural(days ? h % 24 : h, 'hour'),
    minutes % 60 && plural(minutes % 60, 'minute'),
  ].filter(Boolean).join(', ') || 'Less than a minute';
}

export function story(data: Review) {
  const { records, best, milestone, repeats, mean, weekdays, hours } = data;
  const n = records.length;
  const sites = rankLabels(records.map(e => e.site ?? ''));
  const people = rankLabels(records.map(e => e.subject ?? ''));
  const first = new Date(records[0].occurredAt).toLocaleString('en', { month: 'long' });
  const last = new Date(records[n - 1].occurredAt).toLocaleString('en', { month: 'long' });
  const period = first === last ? 'In ' + first : 'From ' + first + ' to ' + last;
  const day = weekdays.indexOf(Math.max(...weekdays));
  const peak = hours.indexOf(Math.max(...hours));
  const low = weekdays.indexOf(Math.min(...weekdays));
  const top = sites.slice(0, 2).reduce((sum, row) => sum + row.count, 0);
  const tagged = people.reduce((sum, row) => sum + row.count, 0);
  const tied = people[0]?.count === people[1]?.count;
  const steps = [0];
  if (best > 0) steps.push(1);
  if (repeats) steps.push(2);
  if (mean !== null) steps.push(3);
  steps.push(4, 5);
  if (sites.length) steps.push(6);
  if (people.length) steps.push(7);
  steps.push(8);

  const chapters = [
    ['Year in Review', 'Your year in focus.', `${period}, you logged ${entries(n)}. Here’s what stood out.`, 'Take a look'],
    ['Personal best', 'Your longest streak.', duration(best, true) + '.\nOkay, that deserves a little applause.', 'See what else'],
    [milestone + '-day streaks', repeats === 1 ? 'You made it.' : repeats + ' separate times.',
      repeats === 1 ? `You reached ${plural(milestone, 'day')}. That’s a milestone worth keeping.` :
        `You made it ${milestone === 7 ? 'a full week' : plural(milestone, 'day')}, then did it ${plural(repeats - 1, 'more time')}.`, 'See my average'],
    ['Average abstinence', mean && mean >= 3600000 ? Math.floor(mean / 3600000) + 'h ' + Math.floor(mean / 60000 % 60) + 'm on average.' : duration(mean ?? 0, false) + '.',
      `Based on ${n === 2 ? 'one completed stretch' : (n - 1) + ' completed stretches'}.\nOnly time between entries counts.`, 'See my week'],
    ['Day of the week', weekdays.filter(x => x === weekdays[day]).length === 1 ? days[day] + 's stood out.' : 'Your week at a glance.',
      `${weekdays[day]} of ${n} fell on a ${days[day]}.` +
      (weekdays[low] < weekdays[day] ? `\n${days[low]}s had ${entries(weekdays[low])}.` : ''), 'See the hours'],
    ['Time of day', hours.filter(x => x === hours[peak]).length === 1 ? 'Around ' + hour(peak) + '.' : 'Across the day.',
      `${entries(hours[peak])} fell between ${hour(peak)} and ${hour(peak + 1)}.\nWhat does that hour usually look like?`, 'Show top places'],
    ['Top places', sites.length >= 2 && top * 2 === n ? 'Two places, half the log.' : plural(sites.length, 'place') + ' logged.',
      `Your ${sites.length > 1 ? 'top two places' : 'top place'} appeared in ${top} of ${entries(n)}.\nEach entry counts once.`, 'Show top people'],
    ['Top people', tied ? 'A shared top spot.' : 'One name stood out.',
      `You added ${plural(people.length, 'name')} across ${entries(tagged)}.\n` +
      (tied ? 'The most frequent names are tied.' : `The first appeared ${plural(people[0]?.count ?? 0, 'time')}.`), 'One last thing'],
    ['A note for next year', 'Those days still count.', 'One entry doesn’t delete everything\nyou did before it.', 'Done'],
  ];
  return { steps, chapters, sites, people };
}
