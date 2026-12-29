// What a link has brought to a mission and nobody has taken yet: the weapon or the pack it builds, its name over it,
// and the ring that closes on the suit as a pack goes on.
import { pieceOf, type Ordnance } from '../../platform/ordnance.ts';
import { drawOrdnanceEmblem, EMBLEM_HEIGHT, EMBLEM_WIDTH } from '../../platform/ordnanceEmblems.ts';
import { isHeavy } from '../../rules/ordnance.ts';
import { ordnanceArt, ordnanceIcon, packPicture } from '../arms/ordnanceArt.ts';
import { heavySoldier } from '../crew/heavySoldier.ts';
import { PIECE } from '../ordnance/clock.ts';
import { groundLabel } from './draw.ts';
import { g, prefs, profile, run } from './frame.ts';
import { soil } from './level.ts';
import { sin } from './shared.ts';
import { floorStamp } from './smoke.ts';
import { suitLock } from './support.ts';
import { transmatFX } from './transmat.ts';

/** How long the ring takes to close, and how long after the link opens its name shows. */
const [RING, NAMED] = [0.55, 1.4];
/** The pieces on the ordnance sheet. The Boost pack uses its Operations artwork. */
const DRAWN: readonly number[] = [1, PIECE.flamethrower, PIECE.lobber, PIECE.pack];

// Keep the station's twin jets at their native aspect inside the link's 128 by 56 pickup frame.
function delivery(slot: number, { id, name, tint }: Ordnance) {
  if (isHeavy(name)) return ordnanceIcon(name);
  if (slot === PIECE.pack) return packPicture();
  return floorStamp(id + 'Pickup', 128, 56, (pen) => {
    pen.translate((128 - EMBLEM_WIDTH) / 2, (56 - EMBLEM_HEIGHT) / 2);
    drawOrdnanceEmblem(pen, id, tint);
  });
}

let [refills, worn] = [0, -Infinity];
let boosted = false;
export function drawLanded(): void {
  const { t, p } = run;
  if (run.brought?.some(({ slot }) => DRAWN.includes(slot))) ordnanceArt();
  // Whoever takes one is seen with it.
  if (run.squad && run.landed?.some(({ slot }) => slot !== PIECE.boost)) heavySoldier();
  for (const { slot, x, z, born } of run.landed ?? []) {
    const piece = pieceOf(slot)!;
    const brought = () => ({ name: piece.id, art: delivery(slot, piece), ground: soil(x, z) });
    transmatFX(x, z, t - born, t, prefs.steady, brought);
  }
  const pack = run.heavy?.pack ?? 0;
  if (pack > refills || (profile.boostPack && !boosted)) worn = t;
  boosted = !!profile.boostPack;
  refills = pack;
  if ((boosted || pack > 0) && t >= worn && t - worn < RING) suitLock(p.x + sin(p.yaw) * 0.02, p.z, (t - worn) / RING);
}

/** The name of each over it. */
export function landedNames(): void {
  for (const { slot, x, z, born } of run.landed ?? []) {
    const at = g.project(x, soil(x, z) + 1.62, z);
    if (run.t - born < NAMED || at.depth <= 0) continue;
    const { name } = pieceOf(slot)!;
    groundLabel('landed-' + slot + '-' + born, name, at.x, at.y, run.aim <= 0.5);
  }
}
