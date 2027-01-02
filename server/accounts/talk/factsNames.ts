// What a question names that the game has numbers for: planets, regions, sides, guns, difficulties, grades and ranks.
// The names come from the game's own tables, and a name typed one letter wrong is still that name.
import { type Archetype, type Foundry, FOUNDRY_MODELS } from '../../../shared/armory.ts';
import { challenges } from '../../../shared/commanders.ts';
import { rankNames } from '../../../shared/crew/serviceRank.ts';
import { lootTier } from '../../../shared/loot.ts';
import { PLANETS, REGIONS } from '../../../shared/war/galaxy.ts';
import { placeOf } from './sceneOf.ts';

/** One of the game's firearms: `model` is its place among its foundry's five. */
export interface Gun {
  readonly name: string;
  readonly foundry: Foundry;
  readonly model: number;
}

export interface Names {
  /** Planets by id, and regions as `tern/cold-harbor`. */
  readonly planets: readonly string[];
  readonly regions: readonly string[];
  /** A foundry's short name, or "Lattice". */
  readonly sides: readonly string[];
  readonly guns: readonly Gun[];
  /** A kind of gun with no maker's name: "sniper". */
  readonly models: readonly number[];
  readonly fires: readonly Archetype[];
  /** 0 Easy to 4 Grim, 0 Common to 4 Isotope and 0 Recruit to 4 Veteran. */
  readonly levels: readonly number[];
  readonly tier?: number;
  readonly rank?: number;
}

const EXPAND: Readonly<Record<string, string>> = {
  ...{ whos: 'who is', whats: 'what is', wheres: 'where is', hows: 'how is', whens: 'when is', thats: 'that is' },
  ...{ u: 'you', ur: 'your', r: 'are', im: 'i am', ive: 'i have', dmg: 'damage', rn: 'right now', thru: 'through' },
  ...{ til: 'until', till: 'until', creds: 'credits', cred: 'credits', armour: 'armor', harbour: 'harbor' },
  ...{ rpm: 'fire rate', mags: 'magazines', mag: 'magazine', gonna: 'going to', abt: 'about', diff: 'difficulty' },
  ...{ isnt: 'is not', dont: 'do not', doesnt: 'does not', havent: 'have not', arent: 'are not', clip: 'magazine' },
  ...{ two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10' },
  ...{ weve: 'we have', theyve: 'they have', lvl: 'level', pls: 'please', plz: 'please', k: 'ok' },
  ...{ medkit: 'medpatch', medkits: 'medpatches', nade: 'grenade', nades: 'grenades', defence: 'defense', w: 'with' },
  ...{ helmet: 'helm', helmets: 'helms', chestplate: 'vest', guild: 'union', clan: 'union' },
};

/** A line in the plainest words: lower case, no marks, short ways of writing written out. */
export const plain = (text: string): string =>
  (
    text
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f'’`]/g, '')
      .replace(/(\d),(\d{3})\b/g, '$1$2')
      .match(/[a-z]+|\d+/g) ?? []
  )
    .map((word) => (Object.hasOwn(EXPAND, word) ? EXPAND[word]! : word))
    .join(' ');

/** Real words one letter off a name, which are not that name. */
const WORDS = new Set('carbine follow fellow breaches breached sickly rough route rouse rogues wander'.split(' '));

/** Whether a word is a name with a letter wrong, missing, extra or swapped. Short names must be right. */
function nearly(word: string, name: string): boolean {
  if (name.length < 5 || word[0] !== name[0] || WORDS.has(word) || Math.abs(word.length - name.length) > 1)
    return false;
  let index = 0;
  while (index < word.length && word[index] === name[index]) index++;
  const [rest, left] = [word.slice(index), name.slice(index)];
  const swapped = rest[0] === left[1] && rest[1] === left[0] && rest.slice(2) === left.slice(2);
  if (swapped || name.length < 6) return swapped;
  return rest.slice(1) === left.slice(1) || rest.slice(1) === left || rest === left.slice(1);
}

interface Found<T> {
  readonly is: T;
  readonly at: number;
}

/** Everything of `list` that a line names, in the order it names them. A longer name hides one inside it. */
function named<T>(line: string, list: readonly (readonly [name: string, is: T])[]): readonly T[] {
  const words = line.split(' ');
  const found: Found<T>[] = [];
  const taken = new Set<number>();
  for (const [name, thing] of list.toSorted((a, b) => b[0].length - a[0].length)) {
    const parts = name.split(' ');
    for (let index = 0; index + parts.length <= words.length; index++) {
      const here = parts.every((part, i) => {
        const word = words[index + i]!;
        return !taken.has(index + i) && (word === part || word === `${part}s` || nearly(word, part));
      });
      if (!here) continue;
      parts.forEach((_part, i) => taken.add(index + i));
      found.push({ is: thing, at: index });
    }
  }
  return [...new Set(found.sort((a, b) => a.at - b.at).map(({ is: thing }) => thing))];
}

const planetNames = [...PLANETS.keys()].map((id) => [id, id] as const);
/** Each region's name, and its words written as one. */
const regionNames = REGIONS.flatMap((id) => {
  const name = plain(placeOf(id).region!).replace(/^the /, '');
  return [[name, id] as const, [name.replaceAll(' ', ''), id] as const];
});
const GUNS: readonly Gun[] = (Object.keys(FOUNDRY_MODELS) as Foundry[]).flatMap((foundry) =>
  FOUNDRY_MODELS[foundry].map((name, model) => ({ name, foundry, model })),
);
const gunNames = GUNS.map((gun) => [gun.name.toLowerCase(), gun] as const);
const sideNames = [
  ...[
    ['crimson', 'Crimson'],
    ['jovian', 'Jovian'],
    ['syndicate', 'Jovian'],
    ['saturnian', 'Saturnian'],
  ],
  ...[
    ['collective', 'Saturnian'],
    ['dorset', 'Dorset'],
    ['consortium', 'Dorset'],
    ['lattice', 'Lattice'],
  ],
] as unknown as readonly (readonly [string, string])[];
/** What players call each of a foundry's five, in the order it makes them. */
const modelNames = [
  ...['carbine', 'rifle', 'assault rifle'].map((name) => [name, 0] as const),
  ...['heavy carbine', 'lmg', 'smg', 'machine gun'].map((name) => [name, 1] as const),
  ...['sniper', 'sniper rifle'].map((name) => [name, 2] as const),
  ...['shotgun', 'shotty'].map((name) => [name, 3] as const),
  ...['handgun', 'pistol', 'sidearm'].map((name) => [name, 4] as const),
];
const FIRES: readonly (readonly [RegExp, Archetype])[] = [
  [/\bburst/, 'burst'],
  [/\b(?:high|(?<!\b(?:how|shoots?|fires?|as) )fast)(?: fire)?(?: rate)?\b(?! difficulty)/, 'high'],
  [/\bmedium\b/, 'medium'],
  [/\b(?:low|(?<!\bhow )slow)(?: fire)?(?: rate)?\b/, 'low'],
];
const indexed = (names: readonly string[]) => names.map((name, index) => [name.toLowerCase(), index] as const);

export const gunOf = (foundry: Foundry, model: number): Gun =>
  GUNS.find((gun) => gun.foundry === foundry && gun.model === model)!;

/** What a line names. The strikes share a word with a gun, and are not it. */
export function namesIn(line: string): Names {
  const noStrikes = line.replace(/\b(?:orbital|walking) barrage\b/g, '');
  const regions = named(line, regionNames);
  // "Frost Needle" names a region and no planet; neither does a region's "flint" or "ember".
  const outside = regions.reduce((text, id) => text.replace(plain(placeOf(id).region!).replace(/^the /, ''), ''), line);
  const tier = named(line, indexed([0, 1, 2, 3, 4].map(lootTier)))[0];
  const rank = named(line, indexed(rankNames)).at(-1);
  return {
    planets: named(outside, planetNames),
    regions,
    sides: named(line, sideNames),
    guns: named(noStrikes, gunNames),
    models: named(line, modelNames),
    levels: named(line, indexed(challenges)),
    fires: FIRES.filter(([shape]) => shape.test(line)).map(([, fire]) => fire),
    ...(tier !== undefined && { tier }),
    ...(rank !== undefined && { rank }),
  };
}
