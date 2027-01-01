import { type Field, type Look, options, style } from './look.ts';
import { roll } from './recruitIdentity.ts';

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
