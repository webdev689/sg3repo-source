// Each key is held with no interpolation. The hand and load travel as
// one crop in free space, then share a drawing with the receiver at contact.
import type { HeavyGun } from '../../rules/ordnance.ts';
import type { Board, Look, OrdnanceArt, Place, Weapon } from './ordnanceArt.ts';
import type { Stand } from './ordnanceHeld.ts';

type Key = readonly [at: number, x: number, y: number];
type Beat = readonly [at: number, x: number, y: number, cel: number];

// Gatling carries its drum behind the cradle. Its old path is unchanged.
const gatling = {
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
} as const;

// During a side load the spare passes in front of the empty well. When
// the lugs meet, a single drawing owns the barrel, load and hand. This
// preserves the partly hidden edges on both sides of the latch. Never put
// an empty socket or a second support hand over those contact drawings.
// [time, body x, body y, pose] with a separate [hand x, hand y] only in
// free travel. Times are thousandths of the release-to-lock interval.
type Exchange = Beat | readonly [at: number, x: number, y: number, cel: 15, handX: number, handY: number];
interface SideLoad {
  spare: string;
  right: number;
  incoming: number;
  path: readonly Exchange[];
  lock: Beat;
}
const sideLoads: Record<Exclude<HeavyGun, 'Gatling'>, SideLoad> = {
  Flamethrower: {
    spare: 'load22',
    right: 88,
    incoming: 424,
    path: [
      [0, 3, 2, 25],
      [50, 2, 3, 24],
      [98, -2, 2, 10],
      [124, 0, 0, 15, 26, -8],
      [155, 0, 0, 15, 18, -4],
      [189, 0, 1, 15, 12, -2],
      [227, 0, 2, 15, 4, 5],
      [269, 0, 3, 15, -2, 17],
      [316, 0, 3, 15, -6, 34],
      [362, 0, 2, 15, -8, 53],
      [424, 0, 2, 15, 0, 47],
      [478, 0, 2, 15, 2, 31],
      [532, 0, 1, 15, 5, 18],
      [587, 0, 1, 15, 9, 7],
      [641, 0, 0, 15, 14, 0],
      [694, 0, 0, 15, 18, -4],
      [746, 0, 0, 15, 26, -8],
      [793, -2, 2, 10],
      [843, 2, 3, 24],
      [900, 3, 3, 25],
      [956, 4, 3, 29],
    ],
    lock: [0, 5, 1, 5],
  },
  Lobber: {
    spare: 'load21',
    right: 94,
    incoming: 435,
    path: [
      [0, 4, 2, 27],
      [45, 3, 3, 25],
      [90, 2, 3, 24],
      [132, 1, 5, 22],
      [175, 0, 0, 15, 22, -6],
      [211, 0, 1, 15, 14, -1],
      [251, 0, 2, 15, 5, 9],
      [294, 0, 3, 15, -1, 24],
      [338, 0, 3, 15, -5, 42],
      [380, 0, 2, 15, -8, 60],
      [435, 0, 2, 15, -4, 52],
      [481, 0, 2, 15, -1, 36],
      [525, 0, 2, 15, 3, 22],
      [573, 0, 1, 15, 9, 10],
      [620, 0, 0, 15, 15, 1],
      [666, 0, 0, 15, 19, -4],
      [710, 0, 0, 15, 22, -6],
      [755, 1, 6, 22],
      [799, 1, 4, 23],
      [842, 2, 3, 24],
      [886, 3, 3, 25],
      [928, 4, 2, 27],
      [966, 2, 2, 29],
    ],
    lock: [0, 3, 0, 5],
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

function held<T extends Key | Exchange>(keys: readonly T[], t: number) {
  let i = keys.length - 1;
  while (i > 0 && t < keys[i]![0]) i--;
  return keys[i]!;
}

export interface Loose {
  place: Place;
  front: boolean;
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
  let beat: Exchange;
  let loose: Loose | undefined;
  const side = gun === 'Gatling' ? undefined : sideLoads[gun];
  let fresh = false;
  if (t < off) beat = held(raise, t * 1000);
  else if (t >= commit) {
    beat = held(close, ((t - commit) * 1000) / (end - commit));
    if (side && beat === close[0]) beat = side.lock;
    fresh = true;
  } else {
    const tick = ((t - off) * 1000) / (commit - off);
    if (side) {
      beat = held(side.path, tick);
      fresh = tick >= side.incoming;
      if (beat.length === 6)
        loose = { place: cels[side.spare]!, right: side.right, dx: beat[4], dy: beat[5], front: true };
    } else {
      const [, x, y] = held(brace, tick);
      beat = [tick, x, y, 15];
      fresh = tick >= gatling.incoming[0][0];
      const [, dx, dy] = held<Key>(fresh ? gatling.incoming : gatling.out, tick);
      loose = { place: cels['load' + gatling.cel]!, right: gatling.right, dx, dy, front: false };
    }
  }
  const [, dx, dy, n] = beat;
  const view = 'load' + n;
  let port = weapon.ports[view]!;
  if (loose && gun === 'Lobber') {
    const source = weapon.ports[sideLoads.Lobber.spare]!;
    const hub = source.hub!;
    port = { ...port, hub: [hub[0] + loose.dx - dx, hub[1] + loose.dy - dy], turned: source.roll };
  }
  return { view, port, dx, dy, fresh, loose };
}

export function layWeapon(board: Board, art: OrdnanceArt, at: Stand, look: Look) {
  const { cels, view, dx, dy, loose } = at;
  if (loose && !loose.front) board.lay(art, loose.place, loose.dx, loose.dy, look, loose.right);
  board.lay(art, cels[view]!, dx, dy, look);
  if (loose?.front) board.lay(art, loose.place, loose.dx, loose.dy, look, loose.right);
}
