// Work on the room graph before the survey draws its spans. The three seals and all service
// stations already exist. Each addition stays entirely on its own side of those seals.
import type { Cell, Grid, Join, Role, Site } from './expeditionPlan.ts';
import { random, shuffled } from './land.ts';

const limit = 24; // Expedition::read
const loading: Record<Site, Role> = { wreck: 'ward', cave: 'drill', derelict: 'freight' };
const service: Record<Site, Role> = { wreck: 'pump', cave: 'sump', derelict: 'turbine' };

// Steps from the chapel behind the archive seal. The last room always has a single
// entrance with a blank wall opposite for the recorder. Two arms can meet before it.
type Fold = { spine: Grid[]; flank?: Grid };
const folds: Fold[] = [
  { spine: [[1, 0]] },
  {
    spine: [
      [1, 0],
      [2, 0],
    ],
  },
  {
    spine: [
      [0, -1],
      [1, -1],
    ],
  },
  {
    spine: [
      [0, 1],
      [1, 1],
    ],
  },
  {
    spine: [
      [0, -1],
      [0, -2],
      [1, -2],
    ],
  },
  {
    spine: [
      [1, 0],
      [1, 1],
      [2, 1],
    ],
    flank: [0, 1],
  },
  {
    spine: [
      [1, 0],
      [1, -1],
      [2, -1],
    ],
    flank: [0, -1],
  },
  {
    spine: [
      [1, 0],
      [1, -1],
      [0, -1],
    ],
  },
  {
    spine: [
      [1, 0],
      [1, 1],
      [0, 1],
    ],
  },
  {
    spine: [
      [1, 0],
      [1, 1],
      [1, 2],
      [2, 2],
    ],
  },
];

export function diversifyCircuits(seed: number, site: Site, cells: Cell[], joins: Join[]) {
  // Retain the two original sets of nine surveys and the two Scrub room walkthroughs.
  if (seed <= 18 || seed === 46 || seed === 130) return;
  const draw = random(seed ^ 0x2a6cae);
  const find = (x: number, z: number) => cells.find(({ at }) => at[0] === x && at[1] === z);
  const room = (role: Role) => cells.find((cell) => cell.role === role)!;
  const start = room('arrival'),
    relay = room('relay');
  const [port, row] = relay.at;
  const shallow = site === 'cave' && row === -2;
  const slots = () => limit - cells.length;
  const linked = (one: Cell, two: Cell) => joins.some(([a, b]) => (one === a && two === b) || (one === b && two === a));
  function pass(one: Cell, two: Cell) {
    if (!linked(one, two)) joins.push([one, two]);
  }
  function fit(x: number, z: number, role: Role): Cell {
    const other = find(x, z);
    if (other) return other;
    const cell: Cell = { at: [x, z], role };
    cells.push(cell);
    return cell;
  }

  // Open the other side of the loading floor. A long apron reaches the supply
  // pocket, a short one brings the squad back to the fork's freight branch.
  function apron() {
    const corner = find(port - 1, row + 1)!;
    const long = row === -2 || draw() < 0.5;
    for (let x = long ? port - 1 : port; x < 0; x++) {
      const last = x === port - 1 ? row + 1 : -1;
      const line: Grid[] = [];
      for (let u = -1; u >= x; u--) line.push([u, 0]);
      for (let v = -1; v > last; v--) line.push([x, v]);
      if (line.filter(([u, v]) => !find(u, v)).length > slots()) continue;
      let here = start;
      for (const [u, v] of line) {
        const next = fit(u, v, u === -1 ? loading[site] : v === 0 ? 'gallery' : 'store');
        pass(here, next);
        here = next;
      }
      pass(here, x === port - 1 ? corner : find(x, -1)!);
      return;
    }
  }

  // A side feed into the relay circuit. The middle of a wide, deep plant can
  // connect three or four work faces. A single-width one just needs a cross-link.
  function manifold() {
    if (port === -1 && row === -2) return;
    if (!find(-1, -2) && !slots()) return;
    const center = fit(-1, -2, service[site]);
    pass(find(-1, -1)!, center);
    pass(center, find(0, -2)!);
    if (port === -2 && row === -3) {
      pass(center, draw() < 0.5 ? find(-2, -2)! : find(-1, -3)!);
    }
  }

  // The original relay room becomes the distribution room when the breaker
  // lives farther outboard. Both sides of the original fork still reach power.
  function outboard() {
    if (shallow) return;
    const pocket = find(port - 1, row + 1)!;
    if (!find(port - 1, row) && !slots()) return;
    const corner = fit(port - 1, row, service[site]);
    pass(pocket, corner);
    pass(corner, relay);
    let breaker = corner;
    if (slots() >= 2 && draw() < 0.55) {
      const feed = fit(port - 1, row - 1, 'gallery');
      breaker = fit(port, row - 1, 'turbine');
      pass(corner, feed);
      pass(feed, breaker);
      pass(breaker, relay);
    }
    relay.role = breaker.role;
    breaker.role = 'relay';
  }

  const vault = new Set<Cell>();
  // Build a second parallel stretch along the route from the roll to the freight latch.
  // Stay south of the register. Never open a passage into the changing station or chapel.
  function returnLane() {
    for (const z of shuffled(row === -3 ? [-2, -1] : [-1], draw)) {
      for (const x of shuffled([1, 2], draw)) {
        const upper = find(x, z),
          lower = find(x, z + 1);
        if (!upper || !lower || !linked(upper, lower)) continue;
        const lane = x === 1 ? 2 : 1;
        const first = find(lane, z),
          second = find(lane, z + 1);
        if ([upper, lower, first, second].some((cell) => cell && vault.has(cell))) continue;
        if (Number(!first) + Number(!second) > slots()) continue;
        if (first && second && linked(first, upper) && linked(first, second) && linked(second, lower)) continue;
        const head = fit(lane, z, 'gallery');
        const tail = fit(lane, z + 1, loading[site]);
        pass(upper, head);
        pass(head, tail);
        pass(tail, lower);
        return;
      }
    }
  }

  function archive() {
    if (shallow) return;
    const chapel = room('chapel'),
      box = room('box');
    const [x, z] = chapel.at;
    const before = joins.find(([, last]) => last === box)![0];
    const spare = before === chapel ? undefined : before;
    const available = slots() + 1 + Number(!!spare);
    const free = ([dx, dz]: Grid) => {
      const cell = find(x + dx, z + dz);
      return x + dx <= 5 && z + dz >= -5 && (!cell || cell === box || cell === spare);
    };
    for (const { spine, flank } of shuffled(folds, draw)) {
      if (spine.length + Number(!!flank) > available || (spare && spine.length === 1)) continue;
      if (!spine.every(free) || (flank && !free(flank))) continue;
      // The chapel and its optional gallery have no other outlet behind the roll gate.
      const last = spine.at(-1)!;
      vault.add(box);
      box.at = [x + last[0], z + last[1]];
      if (spare) spare.at = [x + spine[0]![0], z + spine[0]![1]];
      joins.splice(
        joins.findIndex(([, target]) => target === box),
        1,
      );
      let here = chapel;
      for (const [dx, dz] of spine.slice(0, -1)) {
        const next = fit(x + dx, z + dz, here === chapel ? 'gallery' : service[site]);
        vault.add(next);
        pass(here, next);
        here = next;
      }
      if (flank) {
        const parallel = fit(x + flank[0], z + flank[1], 'store');
        vault.add(parallel);
        pass(chapel, parallel);
        pass(parallel, here);
      }
      pass(here, box);
      return;
    }
  }

  // The circuits compete for a finite room budget. Vary which area gets the
  // extra floor space so a big plant need not always produce a short archive.
  for (const build of shuffled([outboard, manifold, apron, returnLane, archive], draw)) {
    if (draw() < 0.72) build();
  }
}
