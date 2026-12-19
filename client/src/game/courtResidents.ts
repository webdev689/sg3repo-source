import type { Person } from '../gpu/raumData.ts';

// Old closing lines sent the player to named porters and stallholders.
// Give each envoy a landmark a newcomer can recognize from the court.
const directions = new Map([
  ['envoy-0', 'Hear that double strike? Follow the red line to the presses in Cinder Ward.'],
  ['envoy-1', 'The pumps in Slip Exchange sing when a seal goes. Follow the blue line.'],
  ['envoy-2', 'The green path goes to the Terraces. We keep the lamps over the seed trays lit all night.'],
  ['envoy-3', 'Violet stripe to Bastion Row. From the watch post you can hear the tram clear the wall.'],
]);

/** Only the four representatives and members of the commander's own gathering can take an interaction. */
export function canAddress(person: Person): boolean {
  if (directions.has(person.id)) return true;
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
  if (canAddress(person)) return person;
  // Only the first line accompanies a recorded talk pose. Drop the old conversation branches
  // and replace two greetings which invited the player to run an errand or return later.
  const lines = person.lines.slice(0, 1);
  if (person.id === 'local-13') lines[0] = 'The crust goes fast. The next watch will be lucky to get a slice.';
  if (person.id === 'vendor-2') lines[0] = 'See the ring it left? That tells me the size of the old seal.';
  const anonymous = { ...person, name: '', role: '', lines };
  voices.set(anonymous, voiceSeed(person));
  return anonymous;
}

// A blurb's speaker string seeds its timbre. Keep it private to the voice path.
const voices = new WeakMap<Person, string>();
export function voiceSeed(person: Person) {
  return voices.get(person) ?? person.name;
}
