// Commanders with a past for the tests: the watch as it starts, and a day and more of its own hours flown.
import { advance, startWatch } from '../commandPopulation.ts';
import { HOUR } from '../limits.ts';
import { begin, step } from '../../../shared/war/war.ts';

const START = 499_000;
const HOURS = 30;

export function fleet() {
  const records = startWatch();
  let war = begin(START);
  for (let hour = START; hour < START + HOURS; hour++) {
    war = step(war, hour);
    advance(records, hour, war.fronts, new Set());
  }
  return { records, now: (START + HOURS) * HOUR };
}
