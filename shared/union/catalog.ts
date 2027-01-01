import type { WeaponTuning } from '../armory.ts';
// One counter serves Sol Court and every Union frigate. Day is the server's UTC day.
import { PLANETS } from '../war/galaxy.ts';
import type { Frigate, Gear, Item, Prop, Sigil } from './types.ts';
export const charterCost = 500;
export const frigateCost = 6000;
export const capacity = 24;
export const upgradeCost = (level: number) => [0, 2400, 4800][level] ?? 0;
export const destinations = ['raum', ...Array.from(PLANETS.keys()).filter((planet) => planet !== 'raum')];
/** A planet as a player reads it. */
export const planetName = (planet: string) => planet.charAt(0).toUpperCase() + planet.slice(1);
// Indexes are persistent. New approved stencils always follow the original eight.
export const marks = [
  'Star',
  'Cross',
  'Wings',
  'Orbit',
  'Bolt',
  'Spire',
  'Sun',
  'Crown',
  'Anchor',
  'Crescent',
  'Beacon',
  'Falcon',
  'Sabre',
  'Comet',
  'Gate',
  'Compass',
  'Flame',
  'Eye',
  'Helm',
  'Peak',
  'Rook',
  'Wolf',
  'Fleur',
  'Trident',
];
export const bases = ['Shield', 'Roundel', 'Diamond', 'Banner', 'Bastion', 'Hexagon', 'Pennant', 'Winged'];
export const patterns = [
  'Solid',
  'Split',
  'Sash',
  'Quarters',
  'Chevron',
  'Band',
  'Pillars',
  'Saltire',
  'Sunburst',
  'Stairs',
  'Checks',
  'Tide',
];
export const frames = ['Smooth', 'Rivets', 'Chain', 'Bevel', 'Studs', 'Inlaid'];
export const metals = ['Gold', 'Platinum', 'Copper', 'Verdigris', 'Frost', 'Amethyst'];
export const enamels = ['Red', 'Blue', 'Gold', 'Green', 'Violet', 'Silver', 'Coral', 'Ice'];
export const accents = ['Navy', 'Wine', 'Forest', 'Indigo', 'Onyx', 'Clay', 'Teal', 'Ochre'];
export const tints = ['#d2594f', '#6f9fc9', '#efb958', '#66ad8e', '#b893c8', '#c3cbd3', '#e5906d', '#77c2cc'];
export const tasks = [
  { name: 'Return from one mission', need: 1, writs: 5, xp: 12 },
  { name: 'Win with another member', need: 1, writs: 8, xp: 25 },
  { name: 'Complete three sorties', need: 3, writs: 7, xp: 18 },
  { name: 'Win on a hard front', need: 1, writs: 4, xp: 15 },
];
export const guns: Gear[] = ['veil', 'shatter', 'surge'];
export const fittings: Prop[] = [
  'bench',
  'table',
  'lamp',
  'plant',
  'banner',
  'trophy',
  'partition',
  'rug',
  'shelf',
  'sofa',
];
export const gear: Gear[] = ['insignia', 'outfit', 'starfarer', ...guns];
export interface Offer {
  item: Item;
  name: string;
  cost: number;
  detail: string;
}
const counter: Record<Item, [string, number, string]> = {
  insignia: ['Vessel Insignia', 24, 'Display the Union sigil beside the foundry mark.'],
  outfit: ['Union Outfit', 30, 'A commander coat with the Union sigil.'],
  starfarer: ['Starfarer Outfit', 26, 'Uniform and headgear for the crew.'],
  veil: ['Deep Reach · Veil', 48, 'Axis focus adds 25% range and cuts spread by 15%.'],
  shatter: ['Deep Reach · Shatter', 48, 'Fractured Axis cores increase damage by 15%.'],
  surge: ['Deep Reach · Surge', 48, 'Axis charge adds 10% fire rate and 20% reload speed.'],
  bench: ['Watch bench', 5, 'Two seats with a view.'],
  table: ['Mess table', 7, 'A place to share a meal.'],
  lamp: ['Reading lamp', 4, 'Light for late watches.'],
  plant: ['Court fern', 5, 'Grown in Sol Court.'],
  banner: ['Union banner', 6, 'The colors of the Union.'],
  trophy: ['Campaign trophy', 9, 'A reminder of the battles you fought.'],
  partition: ['Bulkhead screen', 5, 'Divide the room without a permanent wall.'],
  rug: ['Woven rug', 4, 'Warm cover for the deck.'],
  shelf: ['Field locker', 6, 'A shelf for field souvenirs.'],
  sofa: ['Deep sofa', 8, 'A soft seat after a long flight.'],
};
export function stock(day: number): Offer[] {
  return [...gear.slice(0, 3), guns[day % guns.length]!, ...fittings].map((item) => {
    const [name, cost, detail] = counter[item];
    return { item, name, cost, detail };
  });
}
const layers = {
  base: bases,
  mark: marks,
  tint: tints,
  pattern: patterns,
  accent: accents,
  metal: metals,
  frame: frames,
};
export function validSigil(sigil: Sigil): boolean {
  if (!sigil || typeof sigil !== 'object' || Array.isArray(sigil)) return false;
  if (!Object.hasOwn(sigil, 'base') || !Object.hasOwn(sigil, 'mark') || !Object.hasOwn(sigil, 'tint')) return false;
  return (Object.keys(sigil) as (keyof Sigil)[]).every(
    (key) => Object.hasOwn(layers, key) && slot(sigil[key]!, layers[key].length),
  );
}
export const slot = (value: number, count: number) => Number.isInteger(value) && value >= 0 && value < count;
export function validPlacement(ship: Frigate, x: number, z: number, turn: number, id?: number): boolean {
  // Leave a cross aisle, an uninterrupted promenade at the window and the full boarding apron.
  return (
    Number.isInteger(x) &&
    Math.abs(x) <= 6 &&
    x !== 0 &&
    Number.isInteger(z) &&
    Math.abs(z) <= 4 &&
    z !== 0 &&
    slot(turn, 4) &&
    !ship.props.some((prop) => prop.id !== id && prop.x === x && prop.z === z)
  );
}
export function axisTuning(gear: Gear): WeaponTuning {
  switch (gear) {
    case 'veil':
      return { range: 25, spread: 15 };
    case 'shatter':
      return { damage: 15 };
    case 'surge':
      return { reload: 20, rpm: 10 };
    case 'insignia':
    case 'outfit':
    case 'starfarer':
      return {};
  }
}
