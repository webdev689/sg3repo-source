// Ordnance reloads use registration points on the 192-wide sheet. The spare
// and its hand move as a single sprite while the receiver stays on one cel.
// A key belongs to the instant it starts, with no cross-fade or rotation.
import type { HeavyGun } from '../../rules/ordnance.ts';
import type { Board, Look, OrdnanceArt, Place, Weapon } from './ordnanceArt.ts';
import type { Stand } from './ordnanceHeld.ts';

type Key = readonly [at: number, x: number, y: number];
type Beat = readonly [at: number, x: number, y: number, cel: number];

interface Part {
  // The cropped spare sits to the left of a clear column in its own pose.
  cel: number;
  right: number;
  out: readonly Key[];
  incoming: readonly Key[];
}

// The pull starts on release. A fresh load enters from below and its last
// anticipation frame holds just short of contact until the room seats it.
// Times are thousandths of the interval between release and commit.
const parts: Record<HeavyGun, Part> = {
  Gatling: {
    cel: 23,
    right: 94,
    out: [
      [0, 41, -2],
      [55, 30, -1],
      [106, 14, 4],
      [163, 2, 9],
      [216, -6, 22],
      [265, -9, 44],
    ],
    incoming: [
      [431, -7, 36],
      [487, -5, 25],
      [548, 0, 16],
      [602, 4, 10],
      [656, 10, 6],
      [724, 16, 4],
      [783, 23, 3],
      [857, 29, 3],
      [910, 34, 3],
      [959, 41, 0],
    ],
  },
  Flamethrower: {
    cel: 22,
    right: 88,
    out: [
      [0, 47, 0],
      [53, 32, -1],
      [115, 12, -2],
      [176, 0, 2],
      [224, -6, 15],
      [277, -8, 31],
      [319, -8, 53],
    ],
    incoming: [
      [424, 0, 47],
      [481, 2, 30],
      [546, 4, 16],
      [611, 8, 6],
      [668, 14, 0],
      [755, 20, -1],
      [823, 29, -2],
      [894, 39, -1],
      [946, 47, 1],
    ],
  },
  Lobber: {
    cel: 21,
    right: 94,
    out: [
      [0, 45, -6],
      [53, 34, -7],
      [117, 21, -6],
      [174, 6, 0],
      [226, -4, 16],
      [282, -8, 35],
      [327, -8, 60],
    ],
    incoming: [
      [435, -4, 52],
      [483, -1, 37],
      [544, 3, 24],
      [604, 9, 10],
      [668, 18, 1],
      [727, 27, -4],
      [789, 34, -5],
      [852, 39, -6],
      [920, 41, -5],
      [966, 48, -6],
    ],
  },
};

// Pick up the weight, set the large silhouette and press the latch.
const raise: readonly Beat[] = [
  [0, 0, 1, 39],
  [70, 3, 5, 39],
  [144, 3, 2, 2],
  [216, 1, 0, 3],
  [279, 1, 0, 4],
  [351, 2, -1, 5],
  [442, 2, 0, 5],
  [559, 0, 2, 5],
];
// Hold one receiver cel during the exchange. Small offsets carry the
// weight of the falling drum and the hand striking the well.
const brace: readonly Key[] = [
  [0, 2, -3],
  [55, 1, -1],
  [121, 0, 2],
  [235, 0, 3],
  [457, 0, 2],
  [630, 0, 0],
  [821, 1, -1],
  [912, 0, 0],
];
const close: readonly Beat[] = [
  [0, 4, -5, 5],
  [115, 2, 2, 5],
  [235, 2, 0, 5],
  [383, 1, 2, 4],
  [508, 0, 1, 3],
  [621, 0, 1, 2],
  [733, 2, 4, 39],
  [843, 0, 1, 39],
  [908, 0, 0, 39],
];

function held<T extends Key | Beat>(keys: readonly T[], t: number) {
  let i = keys.length - 1;
  while (i > 0 && t < keys[i]![0]) i--;
  return keys[i]!;
}

export interface Loose {
  place: Place;
  right: number;
  dx: number;
  dy: number;
}

// Keep all material bytes live. In particular, the Lobber's counter and
// the tank's fuel level travel with the part, not with the receiver.
export function changeLoad(
  gun: HeavyGun,
  weapon: Weapon,
  cels: Stand['cels'],
  t: number,
  off: number,
  commit: number,
  end: number,
) {
  if (weapon.ms.length !== 40 || !cels.load39 || !cels.load15) return;
  let beat: Beat;
  let loose: Loose | undefined;
  const part = parts[gun];
  const split = 'load' + part.cel;
  let fresh = false;
  if (t < off) beat = held(raise, t * 1000);
  else if (t >= commit) {
    beat = held(close, ((t - commit) * 1000) / (end - commit));
    fresh = true;
  } else {
    const tick = ((t - off) * 1000) / (commit - off);
    const [, x, y] = held(brace, tick);
    beat = [tick, x, y, 15];
    fresh = tick >= part.incoming[0]![0];
    const [, dx, dy] = held(fresh ? part.incoming : part.out, tick);
    loose = { place: cels[split]!, right: part.right, dx, dy };
  }
  const [, dx, dy, n] = beat;
  const view = 'load' + n;
  let port = weapon.ports[view]!;
  if (loose && gun === 'Lobber') {
    const source = weapon.ports[split]!;
    const hub = source.hub!;
    port = { ...port, hub: [hub[0] + loose.dx - dx, hub[1] + loose.dy - dy], roll: source.roll };
  }
  return { view, port, dx, dy, fresh, loose };
}

export function layWeapon(board: Board, art: OrdnanceArt, at: Stand, look: Look) {
  const { cels, view, dx, dy, loose } = at;
  if (loose) board.lay(art, loose.place, loose.dx, loose.dy, look, loose.right);
  board.lay(art, cels[view]!, dx, dy, look);
}
