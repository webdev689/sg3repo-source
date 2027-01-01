// A short rehearsal of two possible turns of events under a common starting condition.
// These utilities are relative preferences, never claimed probabilities or mission receipts.
import type { Drill } from '../../shared/commanders.ts';
import type { RecordOfService } from './commandPopulation.ts';
import { rating, type Temper } from './commandTemper.ts';

interface Situation {
  person: Temper;
  pressure: number;
  hurry: number;
  company: number;
}

// No peek at the next combat roll, an absent pilot's private gear or the actual enemy.
export function anticipate(record: RecordOfService, hour: number): Situation {
  const person = record.temper!;
  const fear = person.field?.fear ?? 0;
  const last = record.campaign?.last;
  const recent = last && last[0] <= hour && hour - last[0] < 48;
  const setback = recent && !last[2] ? 12 : 0;
  const pressure = rating(35 + fear * 0.45 + person.fatigue / 4 + setback + record.losses * 6);
  const hurry = rating(person.drive * 0.6 + person.nerve * 0.4 + (person.goal === 'Take a harder run' ? 12 : 0));
  const company = rating(38 + (record.campaign?.partners.length ?? 0) * 8 + record.trust * 2);
  return { person, pressure, hurry, company };
}

function branch(drill: Drill, scene: Situation, pinned: boolean) {
  const { person, company, hurry } = scene;
  let danger = pinned ? 83 : 29;
  let isolated = drill.when === 'separated' ? 85 : 30;
  let distance = drill.when === 'down' ? 68 : 0;
  let time = drill.when === 'extract' ? 72 : 28;
  const screens = 12 + company / 4 + (person.field?.practice ?? 0) / 10;
  function cover() {
    danger -= screens;
    time += 8;
  }
  function regroup() {
    isolated -= 20 + company / 3;
    danger -= 14;
    time += 14;
  }
  switch (drill.act) {
    case 'rescue':
      if (pinned && drill.then === 'cover') cover();
      if (pinned && drill.then === 'regroup') regroup();
      distance -= drill.by === 'nearest' ? 58 : drill.by === 'medic' ? 42 + company / 4 : 46;
      danger += drill.by === 'any' ? 15 : 6;
      time += drill.by === 'medic' ? 10 : 6;
      break;
    case 'cover':
      cover();
      distance -= company / 2;
      break;
    case 'hold':
      danger -= 19;
      time += 14;
      isolated -= 8;
      break;
    case 'regroup':
      regroup();
      break;
    case 'flank':
      isolated += 20;
      danger -= pinned ? 9 : 23;
      time -= 5;
      break;
    case 'push':
      danger += pinned ? 17 : 7;
      isolated += 12;
      time -= 26;
      break;
  }
  // Carry exposure into the follow-up move. Breaking cover with a scattered squad
  // risks a second casualty. Holding a safe position can run out the extraction clock.
  const exposure = rating(danger + Math.max(0, isolated - 50) * 0.25);
  const delay = rating(time + Math.max(0, exposure - 55) * 0.3);
  const protection = (130 - person.nerve) / 200;
  const cohesion = 0.1 + person.loyalty / 600;
  const rescue = 0.23 + person.loyalty / 300 + (person.field?.care ?? 0) / 500;
  const urgency = (drill.when === 'extract' ? 0.42 : 0.14) + hurry / 400;
  const expense = exposure * protection + rating(isolated) * cohesion + delay * urgency + rating(distance) * rescue;
  return rating(95 - expense * 0.7);
}

export function rehearse(drill: Drill, scene: Situation) {
  const pressure = drill.when === 'pinned' ? 100 : scene.pressure;
  const clear = branch(drill, scene, false);
  const pinned = branch(drill, scene, true);
  return { clear, pinned, utility: rating((clear * (100 - pressure) + pinned * pressure) / 100) };
}
