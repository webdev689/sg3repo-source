// Sol Court v2 stores a city sprite seed. Use its actual atlas index for both
// the original field body and the HUD animated service portrait.
import { attireFrom, type Config, type Field, type Look, options, style } from './look.ts';
import { roll } from './recruitIdentity.ts';

const faces = [9, 12, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 26, 27, 28, 29, 30, 31, 32, 34, 35];
const uniforms = [4, 36, 40, 44];
export const factions = ['Crimson', 'Jovian', 'Saturnian', 'Dorset'] as const;

// The orbital wire packs four patterns of twelve colors. Keep the same pilot's paint
// in a public berth, an escort formation and the Members list.
export function commanderPaint(value: number, foundry: (typeof factions)[number]) {
  const seed = value >>> 0;
  const color = seed % 3 ? factions.indexOf(foundry) : (seed >>> 8) % 12;
  return color + 12 * ((seed >>> 16) % 4);
}

export function starfarerHead(seed: number, faction: string): number {
  const value = seed >>> 0;
  const index = factions.findIndex((name) => name === faction);
  if (index < 0) throw new Error('Unknown Starfarer faction');
  return value % 5 === 0 ? uniforms[(value >>> 10) & 3]! + index : faces[(value >>> 4) % faces.length]!;
}

// These are look indices, not new graphics. The skin and beard use the unique
// closest match among all 36 crew.styles patches for each visible face in
// portrait-art.ts (Raum idle frame, facing 0, source rows 19 through 22).
// The original city hair and hats are baked into the sprites. Map their visible
// cut and colour to existing HUD choices. Use its default face shape because
// the legacy format has no portrait-only jaw setting.
type LegacyHead = readonly [skin: number, beard: number, hair: number, color: number, headset: number];
// prettier-ignore
const visible: Readonly<Record<number, LegacyHead>> = {
   9: [2,0,5,1,0], 12: [5,0,5,0,0], 14: [2,0,3,0,0], 15: [5,4,1,0,2],
  16: [3,0,5,1,0], 17: [0,0,4,5,0], 18: [1,0,3,2,0], 19: [4,3,1,0,1],
  20: [1,0,1,1,2], 21: [5,1,1,0,2], 22: [3,0,4,0,0], 23: [3,1,1,1,0],
  24: [2,0,4,1,0], 26: [1,3,2,1,0], 27: [2,2,1,1,0], 28: [0,0,4,3,0],
  29: [3,0,5,2,0], 30: [5,0,1,0,0], 31: [0,3,1,4,2], 32: [0,0,1,1,2],
  34: [4,5,1,0,0], 35: [3,0,5,0,0],
   4: [5,4,1,0,0],  7: [1,0,1,0,1], 37: [0,5,1,0,0], 38: [2,0,1,1,0],
  40: [0,5,1,0,0], 43: [5,3,1,0,0], 45: [4,3,1,0,0], 46: [3,5,1,0,0],
};

export function starfarerLook(seed: number, faction: string): Config {
  const head = visible[starfarerHead(seed, faction)];
  // A closed helmet has no visible face sample. Use the field's existing
  // hand tone and this recruit's own uncovered slot, with the helmet removed.
  const index = seed >>> 4;
  const [tone, beard, hair, color, headset] = head ?? visible[faces[index % faces.length]!]!;
  return {
    skin: head ? tone : index % 6,
    beard,
    hair,
    color,
    headset: head ? headset : 0,
  };
}

/** A Starfarer as they go on a mission: their own head and skin, in their faction's attire. */
export function fieldLook(seed: number, faction: string): Look {
  const look = starfarerLook(seed, faction);
  return style({ ...look, outfit: attireFrom + factions.findIndex((name) => name === faction) });
}

// What a commander has to wear: the officer's coat each of them is issued, and the ones Sol Court's shops sell.
const coats = [0, 0, 0, 0, 0, 0, 1, 2, 5, 6, 7, 8];

/** The look an AI commander made for themselves, each choice their own, as a player makes one at the registry. */
export function commanderLook(seed: number): Look {
  const pick = (field: Field, choices: number) => Math.floor(roll(seed >>> 0, 'commander', field) * choices);
  const [face, skin, hair, beard, color] = (['face', 'skin', 'hair', 'beard', 'color'] as const).map((field) =>
    pick(field, options[field].length),
  );
  return style({ face, skin, hair, beard, color, headset: 0, outfit: coats[pick('outfit', coats.length)] });
}
