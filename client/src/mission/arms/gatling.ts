// The Gatling in the hands: its barrels, which turn as it fires and run down after, and the counter on its back.
import { layWeapon } from './ordnanceReload.ts';
import { guns, type WeaponState } from './guns.ts';
import { type Board, type Look, MADE, MINT, type OrdnanceArt, RED, shown } from './ordnanceArt.ts';
import { OFF, type Stand } from './ordnanceHeld.ts';

const { floor, min, max } = Math;

/** The pictures of a sixth of a turn, how long each shows while it fires, and how many more pass as the barrels run
 *  down over `COAST` seconds from the same speed. */
const [TURNS, EACH, MORE, COAST] = [4, 0.03, 8, 0.48];

/** Which of those pictures shows, `since` seconds after a shot. */
export function turning(since: number): number {
  const shot = TURNS * EACH;
  if (since < shot) return floor(since / EACH);
  const u = min(1, max(0, since - shot) / COAST);
  return floor(MORE * u * (2 - u)) % TURNS;
}

export function drawGatling(board: Board, art: OrdnanceArt, at: Stand, { ammo = 0, steady }: WeaponState): void {
  const { cels, port, dx, dy, reload } = at;
  const { mag, commit } = guns['Gatling']!;
  const rounds = reload === undefined || reload < OFF ? ammo : reload < commit ? 0 : mag;
  const [text, x0, y0] = [String(rounds), port.dial![0] + dx, port.dial![1] + dy];
  const look: Look = (made, _step, _gauge, x, y, ink) => {
    if (made === MADE.gauge && shown(text, x - x0, y - y0, port.roll)) ink.col = rounds ? MINT : RED;
  };
  layWeapon(board, art, at, look);
  const turn = steady || reload !== undefined ? 0 : turning(at.since);
  if (turn) board.lay(art, cels[(at.aimed ? 'brace' : 'spin') + turn]!, dx, dy, look);
}
