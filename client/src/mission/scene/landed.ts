// What a link has brought to a mission and nobody has taken yet: the weapon or the pack it builds, its name over it,
// and the ring that closes on the suit as a pack goes on.
import { pieceOf } from '../../platform/ordnance.ts';
import { ordnanceArt, ordnanceIcon, packPicture } from '../arms/ordnanceArt.ts';
import { heavySoldier } from '../crew/heavySoldier.ts';
import { PIECE } from '../ordnance/clock.ts';
import { rect, text, white } from './draw.ts';
import { Arms } from './elsewhere.ts';
import { edge, g, prefs, run } from './frame.ts';
import { soil } from './level.ts';
import { max, sin } from './shared.ts';
import { suitLock } from './support.ts';
import { transmatFX } from './transmat.ts';

/** How long the ring takes to close, and how long after the link opens its name shows. */
const [RING, NAMED] = [0.55, 1.4];
/** The pieces with pictures of their own, which a mission asks for before a link can bring one. */
const OWN: readonly number[] = [PIECE.flamethrower, PIECE.lobber, PIECE.pack];
const pictureOf = (id: string) =>
  id === 'pack'
    ? packPicture()
    : id === 'flamethrower'
      ? ordnanceIcon('Flamethrower')
      : id === 'lobber'
        ? ordnanceIcon('Lobber')
        : Arms.pickupArt('Gatling');

let [refills, worn] = [0, -Infinity];
export function drawLanded(): void {
  const { t, p } = run;
  if (run.brought?.some(({ slot }) => OWN.includes(slot))) ordnanceArt();
  // Whoever takes one is seen with it.
  if (run.squad && run.landed?.length) heavySoldier();
  for (const { slot, x, z, born } of run.landed ?? []) {
    const { id } = pieceOf(slot)!;
    const brought = () => ({ name: id, art: pictureOf(id), ground: soil(x, z) });
    transmatFX(x, z, t - born, t, prefs.steady, brought);
  }
  const pack = run.heavy?.pack ?? 0;
  if (pack > refills) worn = t;
  refills = pack;
  if (t >= worn && t - worn < RING) suitLock(p.x + sin(p.yaw) * 0.02, p.z, (t - worn) / RING);
}

/** The name of each over it. */
export function landedNames(): void {
  if (run.aim > 0.5) return;
  for (const { slot, x, z, born } of run.landed ?? []) {
    const at = g.project(x, soil(x, z) + 1.62, z);
    if (run.t - born < NAMED || at.depth <= 0) continue;
    const { name } = pieceOf(slot)!;
    const [wide, y] = [name.length * 6 + 16, max(90 + edge.t, at.y)];
    rect(at.x - wide / 2, y - 15, wide, 15, '#07131eef');
    rect(at.x - wide / 2, y - 15, 2, 15, '#79f2d6');
    text(name, at.x + 1, y - 4.4, 10, white, 'center');
  }
}
