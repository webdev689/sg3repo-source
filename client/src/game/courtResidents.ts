import { districts } from '../../../shared/crew/districts.ts';
import { envoyIndex } from '../platform/envoys.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import type { RecruitFaction } from '../../../shared/crew/recruitRoster.ts';
import { vendorGreeting } from '../../../shared/crew/marketStock.ts';
import { marketNames, marketFor } from '../../../shared/crew/market.ts';
import { marketStock } from './marketStock.ts';
import type { Person } from '../gpu/raumData.ts';

// What each envoy says at the desk. These stand in for the longer lines the scene's art carries.
const envoys = new Map<string, readonly string[]>([
  [
    'envoy-0',
    [
      'There’s a fresh roster from the foundry floor. They keep the lights on here.',
      'Fill a request for the press crew and I’ll sign over a crate.',
      'Hear that double strike? Both presses are finally running again.',
    ],
  ],
  [
    'envoy-1',
    [
      'My crews can nurse a leaking line through a week of hard vacuum.',
      'Check the supply list. A full order gets you a crate.',
      'Hear those pumps? A high whistle means a seal’s about to go.',
    ],
  ],
  [
    'envoy-2',
    [
      'We planted our first tray in orbit. Today I sent cuttings to market.',
      'Bring what the growers need and a crate goes back with you.',
      'We light the seed trays all night. The night watch likes the company.',
    ],
  ],
  [
    'envoy-3',
    [
      'Leave your weapon cold in the square, Commander. Anyone can join a watch crew.',
      'We’ll trade gear here. Check the requests if you’re after a crate.',
      'You hear the tram from this watch post. Two more cars and I’m off.',
    ],
  ],
]);

const welcome: Record<RecruitFaction, string> = {
  Crimson: 'I saw your colors from the press floor. We’ve got fresh gear.',
  Jovian: 'Welcome to the Exchange, Commander. Fresh recruits came in with the shipment.',
  Saturnian: 'Our colors suit you, Commander. My crew would save the seeds before the tools.',
  Dorset: 'You’re on the watch bill, Commander. Need a hand picking your crew?',
};

const artisan = 'The cloth is cut here. The dyes come from all four districts.';

// Ambient chatter stays on the recorded talk track. Look up the day's selection on approach,
// never when the scene first loads.
export function counterLines(person: Person, timeMs: number, pledge?: RecruitFaction | null): readonly string[] {
  const envoy = envoyIndex(person.id);
  if (pledge && envoy >= 0) {
    const home = factions.indexOf(pledge);
    const first = envoy === home ? welcome[pledge] : `We can trade here. For recruits, visit ${districts[home]!.name}.`;
    return [first, ...person.lines.slice(1)];
  }
  const id = marketFor(person.id);
  if (!id) return person.lines;
  return [vendorGreeting(id, marketStock(id, timeMs, { pledge: pledge ?? null }).items), artisan];
}

/** Only the five staffed counters and verified squad members can take an interaction. */
export function canAddress(person: Person): boolean {
  if (envoys.has(person.id) || marketFor(person.id)) return true;
  return (
    'soldier' in person &&
    typeof person.soldier === 'string' &&
    !!person.soldier &&
    person.id === 'squad/' + person.soldier
  );
}

/** The crowd keeps its individual voice seeds, animation tracks and incidental speech. */
export function courtResident(person: Person): Person {
  const desk = envoys.get(person.id);
  if (desk) {
    const faction = factions[envoyIndex(person.id)]!;
    return { ...person, role: marketNames[faction], lines: [...desk] };
  }
  const id = marketFor(person.id);
  if (id) return { ...person, role: marketNames[id], lines: [artisan] };
  if (canAddress(person)) return person;
  // Keep just the street line for the authored exchange. Errands and desk branches never enter the crowd.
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

/** A recruit on watch keeps the voice of their field record. A portable one does only when both owner and seed are
 *  present. */
export function soldierVoice(person: Person) {
  if (
    (person.id.startsWith('watch/') || (canAddress(person) && person.id.startsWith('squad/'))) &&
    'seed' in person &&
    typeof person.seed === 'number' &&
    Number.isSafeInteger(person.seed) &&
    person.seed >= 0 &&
    person.seed <= 0xffffffff
  )
    return 'soldier/' + person.seed;
  return;
}
