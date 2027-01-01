// Founders keep their original permutation. Later wings get separate names, even when a pilot retires.
import { PILOT_LIMIT, POPULATION } from '../../shared/commanders.ts';
import { roll, seedOf } from './commandTemper.ts';
import { FACTIONS } from '../../shared/war/territory.ts';
const calls = [
  'Harrow Mott Vale Pike Ward Locke Mercer Yates Reed Calder Roan Quinn Holt Ames Keene Hayes Crowe Finch Vega Shore',
  'Voss Moss Boone Dyer Price Gray Rivers Hart Rowe North Wynn Ellis Hale Rook Carr Kane Mack Ford Nash Byrne',
  'Frost Webb Kade Blair Lark Marr Wolf Dawes Doyle Fisk Finchley West Keel March Rios Flint Cross Hunt Day Sato',
  'Mori Moon Park Chen Patel Ramos Wells Beck Yu Grant Flynn Singh Brooks Rhee Page Shaw Bell Diaz Monroe Kaur',
  'Ash Raines Pratt Quinnell Wren Wellsley Dale Hayeson Mossley Lin Haigh Kent Doyleby Cox Walsh Dunn Oakes Lane Cole Young',
].flatMap((group) => group.split(' '));
const handles =
  'Viper Glass Alloy Static Stone Soft Tin Red Pale Odd Wild Cold Milk Iron High Rust Echo Deep Low Neon'.split(' ');
const tails = 'Fox Wire Moon Moss Finch Tide Bell Mile Sun Star Ice Ash Knife Sea Lark Dawn Hook Bolt Jack Radio'.split(
  ' ',
);

const given =
  'Nora Teo Nell Finn Lena Kai Luca Sia Roma Max Hana Vera Ellis Arlo Jae Mira Ben Isla Mara Leo Priya Kit Enzo Ava Theo'.split(
    ' ',
  );
const family =
  'Vance Dell Gage Chen Wells Silva Moran Dale Frost Miles Kerr Hart Shaw Novak Park Knox York Holt Finch Reed'.split(
    ' ',
  );
const signals =
  'Quiet Cobalt Night Slate Ember Lucky Storm Heavy Rebel Solar Faded Gray Hollow Polar Brass Lunar Blind White Royal Broken Gold Sharp Copper Amber Clear'.split(
    ' ',
  );
// Shuffle only inside this intake. Never change the modulus when a new intake is added.
const pairs = given.length * family.length;
const intake = pairs + signals.length * tails.length;
const tagOf = (index: number) =>
  index < POPULATION ? (index * 127 + 191) % POPULATION : POPULATION + (((index - POPULATION) * 127 + 191) % intake);

function callsign(tag: number) {
  if (tag >= POPULATION) {
    const offset = tag - POPULATION;
    if (offset < pairs) return given[offset % given.length]! + family[Math.floor(offset / given.length)]!;
    const mark = offset - pairs;
    return signals[mark % signals.length]! + tails[Math.floor(mark / signals.length)]!;
  }
  const root = calls[tag % calls.length]!;
  if (tag < 100) return root;
  if (tag < 200) return root + (roll(tag) % 100);
  if (tag < 300) return String.fromCharCode(65 + (roll(tag) % 26)) + '_' + root;
  const index = ((tag - 300) * 137) % 400;
  return handles[index % handles.length]! + tails[Math.floor(index / handles.length)]!;
}
// The private radio can parse every callsign. A reply still requires a present, unmuted speaker.
export const pilotNames = new Set(Array.from({ length: PILOT_LIMIT }, (_unused, tag) => callsign(tag).toLowerCase()));

const first =
  'Iron Red Black Cold White Far High Long Pale Last Lone Dry Silver Lost Quiet Blue Low Old Broken Late Deep Silent Bitter Open Loneward'.split(
    ' ',
  );
const last = [
  'Dawn',
  'Road',
  'Bell',
  'Rain',
  'Light',
  'Shore',
  'Hand',
  'Mile',
  'Gate',
  'Sky',
  'Tide',
  'Signal',
  'Hill',
  'Run',
  'Watch',
  'Wake',
  'Star',
  'Post',
  'Salt',
  'Ash',
  'Sound',
  'Path',
  'Harbor',
  'Cloud',
  'Lantern',
  'Beacon',
  'Wish',
  'Bridge',
  'Ark',
  'Rock',
  'Swan',
  'Comet',
  'Moon',
  'Fleet',
  'Scout',
  'Bird',
  'Stone',
  'Haven',
  'Oak',
  'Spear',
  'Horizon',
  'Arrow',
  'Kite',
  'Flare',
  'Winter',
  'Claw',
  'Drift',
  'Vale',
  'Glen',
  'Spring',
  'Lake',
  'Forge',
  'River',
  'Falcon',
  'King',
  'Peak',
  'Wind',
  'Blade',
  'Frost',
  'Storm',
];
export const callsigns =
  'Rook Lantern Weir Line Sable Archer Stone Gale Drift North Kite Lancer Hound Copper Timber'.split(' ');
const groups = [
  'Salt Company',
  'Home Guard',
  'Third Watch',
  'Night Freight',
  'Nine Bells',
  'The Ferrymen',
  'Tern Volunteers',
  'Heavy Weather',
  'Long Patrol',
  'Firebreak',
  'Foundry Detail',
  'Westbound',
  'The Tenders',
  'Dawn Shift',
  'Signal Hill',
  'Dead Reckoning',
  'Northbound',
  'Far Shore',
  'Iron Line',
  'First Light',
];
const jobs = ['Medic', 'Scout', 'Gunner', 'Engineer'] as const;
export const slotOf = (index: number) => Math.floor(index / 4);
export const nameOf = (index: number) => callsign(tagOf(index));
export const foundryOf = (index: number) => FACTIONS[slotOf(index) % FACTIONS.length]!;
export const groupOf = (index: number) => groups[slotOf(index) % groups.length]!;
/** Each commander's Union as the real register last had it, empty for none. Before it opened, their wing's old one. */
export const unionOf = (records: readonly { union?: string }[]) => (id: number) => records[id]!.union ?? groupOf(id);
export function identity(index: number) {
  return {
    seed: seedOf(index),
    name: nameOf(index),
    pledge: foundryOf(index),
    role: jobs[(index + roll(slotOf(index))) % 4]!,
  };
}

export function vesselName(index: number) {
  const tag = tagOf(index);
  return first[tag % first.length]! + ' ' + last[Math.floor(tag / first.length)]!;
}
