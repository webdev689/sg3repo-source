import { districts, envoyIndex } from '../platform/envoys.ts';
import { factions } from '../platform/portrait/config.ts';
import type { RecruitFaction } from '../platform/recruitRoster.ts';
import { vendorGreeting } from '../platform/marketStock.ts';
import { marketNames, marketFor, type MarketId } from '../platform/market.ts';
import { marketStock } from './marketStock.ts';
import type { Person } from '../gpu/raumData.ts';

// The envoy looks down the alley from the old workshop counter.
const directions = new Map([
  ['envoy-0', 'Hear that double strike? Both presses are finally running again.'],
  ['envoy-1', 'Hear those pumps on the way in? A high whistle means a seal’s about to go.'],
  ['envoy-2', 'We keep the lamps over the seed trays lit all night. The night watch likes the company.'],
  ['envoy-3', 'You can hear the tram from this watch post. Two more cars and my shift’s over.'],
]);

const welcome: Record<RecruitFaction, string> = {
  Crimson: 'I saw your colors from the press floor. Know what keeps that whole line running?',
  Jovian: 'Welcome to the Exchange, Commander. Know where my crews spend most of their shifts?',
  Saturnian: 'Our colors suit you, Commander. My crew would save the seed trays before the tools.',
  Dorset: 'Your name’s on the watch bill, Commander. Ever wonder why we listen for the trams?',
};

const calls: Record<MarketId, string> = {
  black: 'Frags are in the marked cases. How many do you need?',
  convenience: 'Mind the seals. If the strip’s gone grey, bring it back.',
  armory: 'I get a new shipment from each foundry every day.',
  tailor: 'Hold still a second. I’ve got a pin in that cuff.',
};

// Ambient chatter stays on the recorded talk track. Look up the day's selection on approach,
// never when the scene first loads.
export function counterLines(person: Person, timeMs: number, pledge?: RecruitFaction | null): readonly string[] {
  const envoy = envoyIndex(person.id);
  if (pledge && envoy >= 0) {
    const home = factions.indexOf(pledge);
    const first =
      envoy === home
        ? welcome[pledge]
        : `You can look through our files, Commander. Head to ${districts[home]!.name} when you’re ready to hire.`;
    return [first, ...person.lines.slice(1)];
  }
  const id = marketFor(person.id);
  if (!id) return person.lines;
  return [vendorGreeting(id, marketStock(id, timeMs).items), calls[id]];
}

/** Only the eight staffed counters and verified squad members can take an interaction. */
export function canAddress(person: Person): boolean {
  if (directions.has(person.id) || marketFor(person.id)) return true;
  return (
    'soldier' in person &&
    typeof person.soldier === 'string' &&
    !!person.soldier &&
    person.id === 'squad/' + person.soldier
  );
}

/** The crowd keeps its individual voice seeds, animation tracks and incidental speech. */
export function courtResident(person: Person): Person {
  const closingLine = directions.get(person.id);
  if (closingLine) return { ...person, lines: [...person.lines.slice(0, 2), closingLine] };
  const id = marketFor(person.id);
  if (id) return { ...person, role: marketNames[id], lines: [calls[id]] };
  if (canAddress(person)) return person;
  // Only the first line accompanies a recorded talk pose. Drop the old conversation branches
  // and keep bystanders from inviting the player on an errand.
  const lines = person.lines.slice(0, 1);
  if (person.id === 'local-13') lines[0] = 'The crust goes fast. The next watch will be lucky to get a slice.';
  const anonymous = { ...person, name: '', role: '', lines };
  voices.set(anonymous, voiceSeed(person));
  return anonymous;
}

// A blurb's speaker string seeds its timbre. Keep it private to the voice path.
const voices = new WeakMap<Person, string>();
export function voiceSeed(person: Person) {
  return voices.get(person) ?? person.name;
}
