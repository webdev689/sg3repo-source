// Keep the 500 identities stable across the field, the register and the radio.
import { POPULATION } from '../../shared/commanders.ts';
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

function callsign(tag: number) {
  const root = calls[tag % calls.length]!;
  if (tag < 100) return root;
  if (tag < 200) return root + (roll(tag) % 100);
  if (tag < 300) return String.fromCharCode(65 + (roll(tag) % 26)) + '_' + root;
  const index = ((tag - 300) * 137) % 400;
  return handles[index % handles.length]! + tails[Math.floor(index / handles.length)]!;
}
// Let a chat poll recognize a call without projecting all 500 service records.
export const pilotNames = new Set(Array.from({ length: POPULATION }, (_unused, tag) => callsign(tag).toLowerCase()));

const first =
  'Iron Red Black Cold White Far High Long Pale Last Lone Dry Silver Lost Quiet Blue Low Old Broken Late Deep Silent Bitter Open Loneward'.split(
    ' ',
  );
const last =
  'Dawn Road Bell Rain Light Shore Hand Mile Gate Sky Tide Signal Hill Run Watch Wake Star Post Salt Ash'.split(' ');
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
export const nameOf = (index: number) => callsign((index * 127 + 191) % POPULATION);
export const foundryOf = (index: number) => FACTIONS[slotOf(index) % FACTIONS.length]!;
export const groupOf = (index: number) => groups[slotOf(index) % groups.length]!;
export function identity(index: number) {
  return {
    seed: seedOf(index),
    name: nameOf(index),
    pledge: foundryOf(index),
    role: jobs[(index + roll(slotOf(index))) % 4]!,
  };
}

export function vesselName(index: number) {
  const tag = (index * 127 + 191) % POPULATION;
  return first[tag % first.length]! + ' ' + last[Math.floor(tag / first.length)]!;
}
