// A single inspection request carries every turn. The page can rotate the selected commander
// without further room queries, changing the wearer's pose or touching the player's preview.
import type { Sigil } from '../../../shared/union/types.ts';
import { dressedLook } from '../../../shared/union/uniform.ts';
import { rig } from '../mission/crew/atlas.ts';
import { style, type Config } from '../mission/crew/look.ts';
import { canvas } from '../mission/crew/pen.ts';
import { actorCard } from './courtActors.ts';

/** Eight 48 × 64 Court cells, front first. Both the look and the optional coat belong to the inspected account. */
export function inspectCommander(look: Config, mark?: Sigil): ImageData | undefined {
  if (!rig || !look) return;
  const uniform = mark ? dressedLook(style(look), { outfit: true, headgear: 0, sigil: mark }) : look;
  const draw = actorCard();
  const sheet = canvas(48 * 8, 64);
  const pen = sheet.getContext('2d', { willReadFrequently: true })!;
  for (let facing = 0; facing < 8; facing++) {
    const { portrait } = draw(uniform, facing, 'idle', 0, undefined, mark);
    pen.drawImage(portrait, facing * 48, 0);
  }
  return pen.getImageData(0, 0, sheet.width, sheet.height);
}
