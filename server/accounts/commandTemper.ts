// Dispositions evolve over several runs. Spirit and fatigue can change in a single watch.
import type { Pilot } from '../../shared/commanders.ts';
import type { RecordOfService } from './commandPopulation.ts';
import type { PilotResult } from './commandMemory.ts';
import type { Experience } from './commandExperience.ts';
import type { SocialLife } from './commandPeers.ts';

export function roll(key: number) {
  let state = Math.imul(key ^ (key >>> 16), 0x7feb352d);
  state = Math.imul(state ^ (state >>> 15), 0x846ca68b);
  return (state ^ (state >>> 16)) >>> 0;
}

const traits = ['Careful', 'Bold', 'Loyal', 'Restless', 'Quiet'] as const;
type Goal =
  | 'Train the crew'
  | 'Upgrade kit'
  | 'Hold the line'
  | 'Find a wingmate'
  | 'Settle a score'
  | 'Regroup'
  | 'Take a harder run';

interface Tendencies {
  nerve: number;
  warmth: number;
  loyalty: number;
  drive: number;
}

export interface Temper extends Tendencies, SocialLife {
  field?: Experience;
  reputation: number;
  spirit: number;
  fatigue: number;
  goal: Goal;
  review: number;
}

export const seedOf = (index: number) => roll(index + 7193);
const origin = (index: number) => traits[seedOf(index) % traits.length]!;
export const rating = (value: number) => Math.max(0, Math.min(100, Math.round(value)));
const drift = (value: number, target: number) => value + Math.sign(target - value);

// Keep the original disposition as a slight bias. A series of defeats can make a daring pilot cautious.
export function baseline(index: number): Tendencies {
  const seed = seedOf(index);
  const style = origin(index);
  const spread = (axis: number) => 34 + (roll(seed + axis) % 33);
  return {
    nerve: style === 'Bold' ? spread(1) + 26 : style === 'Careful' ? spread(1) - 26 : spread(1),
    warmth: spread(2) - (style === 'Quiet' ? 26 : 0),
    loyalty: spread(3) + (style === 'Loyal' ? 26 : 0),
    drive: spread(4) + (style === 'Restless' ? 26 : 0),
  };
}

// Upgrade existing service records without inventing prior conversations. Only earned trust carries over.
export function disposition(index: number, record: RecordOfService): Temper {
  if (record.temper) return record.temper;
  const { partner, trust } = record;
  const value = rating(50 + trust * 4);
  return (record.temper = {
    ...baseline(index),
    reputation: 50,
    spirit: 50,
    fatigue: 0,
    goal: 'Train the crew',
    review: -1,
    peers: trust > 0 ? [{ id: partner, at: -1, affinity: value, trust: value, respect: 50, resentment: 0 }] : [],
    stories: [],
  });
}

export function trait(index: number, person: Temper): Pilot['trait'] {
  const { nerve, warmth, loyalty, drive } = person;
  const scores = { Careful: 100 - nerve, Bold: nerve, Loyal: loyalty, Restless: drive, Quiet: 100 - warmth };
  const favorite = origin(index);
  scores[favorite] += 7;
  return traits.reduce((best, style) => (scores[style] > scores[best] ? style : best), favorite);
}

export function feeling(person: Temper) {
  if (person.spirit < 23) return 'Shaken';
  if (person.fatigue > 62) return 'Weary';
  if (person.spirit < 39) return 'Frustrated';
  if (person.spirit > 80) return 'Elated';
  if (person.spirit > 61) return 'Hopeful';
  if (person.drive > 66 && person.fatigue < 25) return 'Restless';
  return 'Steady';
}

function chooseGoal(index: number, record: RecordOfService, person: Temper, hour: number): Goal {
  const coin = roll(seedOf(index) + hour * 101);
  if (person.fatigue >= 70 || person.spirit < 25 || record.losses > 1 || (person.field?.fear ?? 0) >= 40)
    return 'Regroup';
  if ((person.field?.care ?? 0) >= 24 && person.loyalty >= 53) return 'Hold the line';
  if (person.peers.some((peer) => peer.resentment >= 35) && person.drive + (coin % 47) >= 70) return 'Settle a score';
  if (record.crew.some((slot) => slot[1] < 3) && person.loyalty >= 42) return 'Train the crew';
  if ((record.kit < 4 || record.modules < 9) && coin % 3 === 0) return 'Upgrade kit';
  if (person.warmth + person.loyalty >= 90 && !person.peers.some((peer) => peer.trust >= 68)) return 'Find a wingmate';
  if (person.nerve + person.drive + (coin % 40) >= 130) return 'Take a harder run';
  return coin % 5 === 0 ? 'Train the crew' : 'Hold the line';
}

export function nextWatch(index: number, record: RecordOfService, hour: number) {
  const person = disposition(index, record);
  const rest = record.order === 'Off duty' || record.order === 'Refitting' || record.order === 'Standing by';
  const field = person.field;
  if (field && field.hour < hour) {
    // Time away eases fear faster than accumulated skill or a bond with a soldier.
    const elapsed = hour - field.hour;
    field.hour = hour;
    field.fear = rating(field.fear - elapsed * (rest ? 4 : 1));
    if (rest || (hour + index) % 3 === 0) field.confidence = drift(field.confidence, 50);
    // Readiness needs regular drills. The urgency of tending wounds fades faster than
    // readiness, while the incident itself and the soldier's service record survive.
    const cycles = Math.floor((hour + index) / 6) - Math.floor((hour + index - elapsed) / 6);
    if (cycles) {
      field.care = Math.floor(field.care * 0.84 ** cycles);
      field.practice = Math.floor(field.practice * 0.94 ** cycles);
    }
    if ((hour + index) % 24 === 0) {
      for (const pair of field.bonds) pair[1] = Math.floor(pair[1] * 0.97);
    }
    field.past = field.past.filter((battle) => hour - battle[0] < battle[5] * 48);
  }
  person.fatigue = rating(person.fatigue - (rest ? 12 : 4));
  person.spirit = drift(person.spirit, 50);
  if (rest) person.spirit = drift(person.spirit, 50);
  // Time away softens changes to habits, but leaves a pilot's history and friendships intact.
  if ((hour + index) % 6 === 0) {
    const initial = baseline(index);
    for (const axis of ['nerve', 'warmth', 'loyalty', 'drive'] as const) {
      const distance = initial[axis] - person[axis];
      person[axis] += Math.sign(distance) * Math.ceil(Math.abs(distance) / 6);
    }
    person.reputation = rating(50 + (person.reputation - 50) * 0.87);
  }
  if (
    hour >= person.review ||
    person.fatigue >= 70 ||
    person.spirit < 25 ||
    record.losses > 1 ||
    (person.goal === 'Find a wingmate' && person.peers.some((peer) => peer.trust >= 68)) ||
    (person.goal === 'Settle a score' && !person.peers.some((peer) => peer.resentment >= 32)) ||
    (person.goal === 'Upgrade kit' && record.kit === 4 && record.modules === 9)
  ) {
    person.goal = chooseGoal(index, record, person, hour);
    person.review = hour + (person.goal === 'Regroup' ? 2 : 6 + (roll(index + hour) % 13));
  }
}

// Only an accepted receipt or a completed simulation reaches here. No account or chat text enters public history.
export function learned(person: Temper, won: boolean, level: number, injury = false) {
  person.fatigue = rating(person.fatigue + 10 + level * 2 + (won ? 0 : 7));
  person.spirit = rating(person.spirit + (won ? 11 + level : -20) - (injury ? 8 : 0));
  person.nerve = rating(person.nerve + (won ? 2 : -3) - (injury ? 2 : 0));
  person.drive = rating(person.drive + (won ? 1 : person.loyalty > 65 ? 2 : -2));
  person.reputation = rating(person.reputation + (won ? 1 : -2));
  if (injury) person.loyalty = rating(person.loyalty + 2);
  if (!won || person.goal === 'Take a harder run') person.review = -1;
}

// A room can confirm a missed extraction or rescue even if the objective succeeded.
// Changes to outlook do not alter the report, its pay, or the player's private memory.
export function returned(person: Temper, result: PilotResult) {
  if (result.status === 'left') {
    person.spirit = rating(person.spirit - 33);
    person.nerve = rating(person.nerve - 7);
    person.review = -1;
  }
  if (result.rescued || result.status === 'carried') {
    person.loyalty = rating(person.loyalty + 6);
    person.warmth = rating(person.warmth + 4);
  }
  if (result.aid) {
    person.reputation = rating(person.reputation + 5);
    person.loyalty = rating(person.loyalty + 3);
  }
  if (result.lastStand) {
    person.fatigue = rating(person.fatigue + 14);
    person.reputation = rating(person.reputation + 3);
  }
  if ((result.level ?? 0) >= 3 && result.status !== 'left') person.nerve = rating(person.nerve + 2);
}

export function risk(person: Temper) {
  if (person.field) {
    if (person.field.fear >= 45) return -2;
    if (person.field.fear >= 24 || person.field.confidence < 32) return -1;
    if (person.field.confidence >= 75 && person.fatigue < 56 && person.goal !== 'Regroup') return 1;
  }
  if (person.goal === 'Regroup' || person.spirit < 25 || person.nerve < 35) return -1;
  if (person.goal === 'Take a harder run' || person.goal === 'Settle a score' || person.nerve >= 69) return 1;
  return 0;
}

export function pace(index: number, person: Temper) {
  const frequency = 2 + Math.floor((roll(seedOf(index) + 290) % 100) ** 2 / 155);
  const motivation = Math.round((person.drive - 50) / 6) + (person.goal === 'Upgrade kit' ? 7 : 0);
  return Math.max(
    2,
    frequency +
      motivation -
      Math.floor((person.field?.fear ?? 0) / 6) -
      Math.floor(person.fatigue / 4) -
      (person.goal === 'Regroup' ? 30 : 0),
  );
}
