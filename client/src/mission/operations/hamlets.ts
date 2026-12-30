// Draws a township or a roadside yard from its plan: worn lanes first, then every lot in its own frame, then the lamps,
// wires and signs that tie them together. Beyond a few hundred metres a lot is only its mass and its roof.
import { cos, sin, tau } from '../field/kit.ts';
import { bulk, type Stage } from './breakable.ts';
import { sides, colony, type Colony } from './colony.ts';
import { sinking, sunk } from './comingDown.ts';
import { tone, earth } from './ecology.ts';
import { hash } from './facades.ts';
import { carving } from './carving.ts';
import { lotDown, lotDownFar, razedKit, tornHeight } from './homeRuins.ts';
import { gable, homes, lookOf, massed, roofed } from './homes.ts';
import { lotRuin } from './ruin.ts';
import { bone, coal, frame, insetKit, lamp, orange, rust, steel, trim, yellow, type Raw } from './siteKit.ts';
import { offLane, size, type Lane, type Lot, type LotKind, type Town } from './townPlan.ts';
import { shelter } from './interiors.ts';
import { townFloors } from './storeys.ts';
import { drawInside, type Inside } from './roomArt.ts';
import { works } from './yardWork.ts';
import type { Terrain } from './provinces.ts';

const painters: Record<LotKind, (c: Colony, lot: Lot) => void> = { ...homes, ...works };
/** A lot's outside. One with rooms has its doors and windows open, until it is down. */
function painted(c: Colony, lot: Lot, stage: Stage = 0) {
  const size = bulk(lot.kind),
    floors = stage === 2 ? [] : townFloors(lot, size, stage === 1),
    shell = floors.length ? carving(c, floors, true) : undefined;
  painters[lot.kind](shell?.kit ?? c, lot);
  shell?.close(!lot.broken && !stage);
  if (shell || stage) return;
  for (const part of shelter(lot, size) ?? [])
    if (part.storage) colony(insetKit(c, 0, 0, 0, lot.seed, part[4]), c.terrain).store(part[0], part[1], part.storage);
}

/** What a traffic of boots and wheels leaves in each climate. */
const track: Record<Terrain, number> = {
  spore: 0x5d4e3b,
  ocean: 0x4b493b,
  frost: 0x737b7e,
  cinder: 0x4a3a33,
  desert: 0x8d6643,
  crystal: 0x4d3b45,
  storm: 0x43464f,
};
const pitched: Partial<Record<LotKind, number>> = {
  cottage: 1.6,
  terrace: 1.7,
  hall: 4.2,
  workshop: 1.6,
  tent: 1.4,
  glasshouse: 1.2,
};

/** A lot from far off: one box and a roof in the colours the near one would show. */
function mass(c: Colony, lot: Lot) {
  const { kind, broken, seed } = lot,
    look = lookOf(c, lot);
  if (look) {
    massed(c, kind, look, look.top);
    return roofed(c, kind, look);
  }
  if (kind === 'tower') {
    c.box(0, 4.85, 0, 7.6, 9.7, 7.6, c.paint);
    for (const s of sides) for (const t of sides) c.bar([s * 4, 0, t * 4], [s * 3.9, 10, t * 3.9], 0.24, frame, 3);
    return c.skin(0, 0, 9.7, 16.4, 3.9, 3.4, c.paint, c.wallTint, 7);
  }
  if (kind === 'stack' || kind === 'truck') {
    // From here the wheels are one block, which the painter of vehicles leaves out.
    if (kind === 'truck') c.box(0, 0.24, 0, 4.4, 0.48, 1.9, coal);
    return works[kind](c, lot, 2);
  }
  const [w, d, h] = size[kind],
    ridge = pitched[kind] ?? 0,
    own = [c.paint, 0x5b5f52, steel, c.paint][seed & 3]!;
  const body: Partial<Record<LotKind, number>> = {
    garden: 0x58643e,
    solar: 0x1c3a58,
    glasshouse: 0x5d8078,
    tent: 0x8a8468,
  };
  const col = body[kind] ?? tone(c.wallTint, 0x3a3634, broken ? 0.5 : 0.12);
  const [bw, bd] = [w * 0.86, d * 0.84];
  if (kind === 'solar') {
    c.box(0, 0.74, 0, 10, 1.48, 0.1, steel);
    return c.box(0, 1.5, 0, w, 0.12, 4, col, 0, 0.5);
  }
  c.box(0, (h - ridge) / 2, 0, bw, h - ridge, bd, col);
  if (ridge) gable(c, [bw, bd], h - ridge, ridge, c.terrain === 'frost' ? 0xcedde2 : col, col, 0.6, -1);
  else if (h > 2) c.box(0, h, 0, bw + 0.6, 0.3, bd + 0.6, own);
}

function lay(c: Colony, { line, half }: Lane, seed: number, y: number) {
  const col = track[c.terrain],
    worn = earth[c.terrain].bare;
  const at = (i: number, v: number): [number, number, number] => {
    const a = line[Math.max(0, i - 1)]!,
      b = line[Math.min(line.length - 1, i + 1)]!,
      l = Math.hypot(b.x - a.x, b.z - a.z);
    return [line[i]!.x - ((b.z - a.z) / l) * v, y, line[i]!.z + ((b.x - a.x) / l) * v];
  };
  // The verge frays by a hash of the corner, so two lengths of lane always meet edge to edge. Past the last lot the
  // lane narrows and its colour goes, as wheels spread out.
  const open = (i: number) => Math.min(1, (0.35 + Math.min(i, line.length - 1 - i)) / 1.6);
  const edge = (i: number, s: number) => s * open(i) * (half + 0.4 + 1.3 * hash(seed, i, s + 1));
  const verge = tone(col, worn, 0.55);
  for (let i = 1; i < line.length; i++) {
    const thin = Math.min(open(i - 1), open(i)) < 1,
      way = tone(col, worn, 0.85 - 0.425 * (open(i - 1) + open(i)));
    c.quad(at(i - 1, edge(i - 1, -1)), at(i, edge(i, -1)), at(i, edge(i, 1)), at(i - 1, edge(i - 1, 1)), way);
    for (const s of sides) {
      const out = (k: number) => edge(k, s) + s * open(k) * (0.5 + 0.8 * hash(seed, k, 11));
      const strip = [at(i - 1, edge(i - 1, s)), at(i, edge(i, s)), at(i, out(i)), at(i - 1, out(i - 1))] as const;
      if (s > 0) c.quad(...strip, verge);
      else c.quad(strip[3], strip[2], strip[1], strip[0], verge);
      if (thin) continue;
      const rut = (k: number, w: number): [number, number, number] => {
        const [x, h, z] = at(k, s * (1.05 + 0.2 * hash(seed, k, 5)) + w);
        // Half the step between two lanes: a whole one would level the ruts with the lane that crosses over them.
        return [x, h + 0.004, z];
      };
      c.quad(
        rut(i - 1, -0.4),
        rut(i, -0.4),
        rut(i, 0.4),
        rut(i - 1, 0.4),
        tone(col, 0x1f1c1a, 0.24 + 0.1 * hash(seed, i, 7)),
      );
    }
  }
}

/** Lamps down each lane on alternate sides, wired one to the next. */
function wires(c: Colony, town: Town, ruined: boolean) {
  town.lanes.forEach(({ line, half }, k) => {
    let last: [number, number, number] | undefined;
    for (let i = 1; i < line.length - 1; i += 2) {
      const a = line[i]!,
        b = line[i + 1]!,
        l = Math.hypot(b.x - a.x, b.z - a.z),
        s = (i >> 1) % 2 ? 1 : -1;
      const x = a.x - (s * (b.z - a.z) * (half + 1.5)) / l,
        z = a.z + (s * (b.x - a.x) * (half + 1.5)) / l;
      if (town.lanes.some((o, j) => j !== k && offLane(o, x, z) < o.half + 1)) continue;
      const dead = ruined && hash(town.lots.length, i, k) < 0.7,
        yaw = Math.atan2(a.z - z, a.x - x);
      c.bar([x, 0, z], [x, 6.4, z], 0.12, frame, 5);
      c.box(x + cos(yaw), 6.3, z + sin(yaw), 2, 0.14, 0.34, coal, yaw);
      c.box(x + cos(yaw) * 1.5, 6.2, z + sin(yaw) * 1.5, 0.9, 0.1, 0.28, dead ? rust : lamp, yaw);
      c.box(x, 1.5, z, 0.3, 0.24, 0.3, c.accent);
      if (last && !dead) c.cable(last, [x, 6.1, z], 0.7, 0.035);
      last = [x, 6.1, z];
    }
  });
}

function middle(c: Colony, town: Town, ruined: boolean) {
  const { square } = town;
  if (!square) return;
  const { x, z, radius } = square;
  const { box, bar, drum } = c;
  // Flags laid ring by ring, so the square reads as built rather than worn.
  for (let ring = 0; ring < 3; ring++)
    for (let i = 0; i < 14; i++) {
      const p = (k: number, r: number): [number, number, number] => [
        x + cos((k * tau) / 14) * r,
        0.062,
        z + sin((k * tau) / 14) * r,
      ];
      const [r0, r1] = [((ring + 0.04) * radius) / 3, ((ring + 0.98) * radius) / 3];
      if (ruined && hash(town.lots.length, ring, i) < 0.35) continue;
      c.quad(p(i + 0.03, r0), p(i + 0.97, r0), p(i + 0.97, r1), p(i + 0.03, r1), (i + ring) % 3 ? 0x77746a : 0x696760);
    }
  drum(x + 4.2, z, 0, 0.9, 1.5, 0x5f5d55, 10);
  drum(x + 4.2, z, 0.86, 0.92, 1.2, 0x2a4348, 10);
  drum(x + 4.2, z, 0, 2, 0.2, steel, 6);
  bar([x + 4.2, 1.9, z], [x + 5, 1.7, z], 0.09, steel, 4);
  // The board and the mast stand on the far side from the pump, clear of the wheels between.
  box(x - 5, 1.5, z - 5, 0.16, 1.5, 2.4, 0x6b5a43);
  for (let i = 0; i < 4; i++)
    box(x - 4.9, 1.3 + (i % 2) * 0.5, z - 5.8 + i * 0.5, 0.05, 0.4, 0.36, i % 3 ? bone : c.accent);
  for (const s of sides) bar([x - 5, 0, z - 5 + s * 1.1], [x - 5, 2.4, z - 5 + s * 1.1], 0.09, frame, 4);
  // Flags on lines from the four corners of the square to a mast in the middle.
  const mast = x - 5;
  bar([mast, 0, z], [mast, 8.2, z], 0.13, frame, 6);
  drum(mast, z, 0, 0.5, 0.5, steel, 7);
  for (let k = 0; k < 4; k++) {
    if (ruined && k !== 1) continue;
    const a = 0.8 + (k * tau) / 4,
      end: [number, number, number] = [x + cos(a) * radius, 4.8, z + sin(a) * radius];
    bar([end[0], 0, end[2]], end, 0.1, frame, 4);
    const at = (t: number): [number, number, number] => [
      mast + (end[0] - mast) * t,
      8 - 3.2 * t - 3.4 * t * (1 - t),
      z + (end[2] - z) * t,
    ];
    for (let i = 0; i < 9; i++) {
      c.bar(at(i / 9), at((i + 1) / 9), 0.025, coal, 3);
      const [u, y, v] = at((i + 0.5) / 9);
      c.tri(
        [u - 0.3 * cos(a), y, v - 0.3 * sin(a)],
        [u + 0.3 * cos(a), y, v + 0.3 * sin(a)],
        [u, y - 0.75, v],
        i % 2 ? c.accent : bone,
      );
    }
  }
}

/** How far down each of a town's lots is, by its place in the plan. */
export type LotStage = (lot: number) => Stage;
const standing: LotStage = () => 0;

/** A lot's own frame in the town's, with what is over its broken walls cut away where it is torn. */
const frameOf = (c: Colony, lot: Lot, stage: Stage, through?: (raw: Raw) => Raw) =>
  stage
    ? razedKit(c, lot, stage, through)
    : colony(insetKit(c, lot.x, lot.z, lot.spin, lot.seed, lot.rise, through), c.terrain, c.cleared);
/** What stands in a lot's rooms. */
const furnished = (own: Colony, lot: Lot, stage: Stage, inside: Inside) =>
  drawInside(own, townFloors(lot, bulk(lot.kind), stage === 1), !lot.broken && !stage, inside);

/** A lot on its way down, `age` seconds after it gave way, over what it leaves. `was` is how far down it was before. */
export function lotFalling(c: Colony, lot: Lot, now: Stage, was: Stage, age: number, inside: Inside): void {
  const box = bulk(lot.kind),
    torn = tornHeight(lot),
    floor = now === 1 ? torn : 0,
    drop = sunk(age, (was ? torn : box[2] + (pitched[lot.kind] ?? 0)) - floor);
  if (drop === null) return;
  const through = sinking(drop, lotRuin(lot.seed, box).lean * Math.min(0.2, age * 0.16), floor);
  if (was) lotDown(c, lot, was, painted, through);
  else painted(frameOf(c, lot, was, through), lot);
  furnished(frameOf(c, lot, was, through), lot, was, inside);
}

/** A town's lanes and the outside of its lots, and as much of their rooms as `inside` says. */
export function drawTown(
  c: Colony,
  town: Town,
  ruined: boolean,
  far: boolean,
  down: LotStage = standing,
  inside: Inside = 'dressed',
): void {
  const seed = town.lots.length * 71 + c.seed;
  town.lanes.forEach((lane, i) => lay(c, lane, seed + i * 7, 0.046 - i * 0.008));
  for (const [i, all] of town.lots.entries()) {
    const stage = down(i),
      wreck = stage > 0 && all.kind === 'truck',
      lot = wreck ? { ...all, broken: true } : all;
    if (far) {
      const own = frameOf(c, lot, 0);
      if (stage && !wreck) lotDownFar(own, lot, stage);
      else mass(own, lot);
    } else if (stage && !wreck) lotDown(c, lot, stage, painted);
    else painted(frameOf(c, lot, 0), lot);
  }
  middle(c, town, ruined);
  if (far) return;
  wires(c, town, ruined);
  townRooms(c, town, down, () => inside);
}

/** The rooms of a town's lots by themselves, as much of each as `inside` says. */
export function townRooms(c: Colony, { lots }: Town, down: LotStage, inside: (lot: number) => Inside): void {
  for (const [i, lot] of lots.entries()) {
    const stage = down(i),
      shown = inside(i);
    if (shown !== 'none' && stage < 2) furnished(frameOf(c, lot, stage), lot, stage, shown);
  }
}

/** The company town at a landmark. A ruined one has grown a heart of crystal and been closed off at the road. */
export function township(
  c: Colony,
  town: Town,
  ruined: boolean,
  radius: number,
  far: boolean,
  down?: LotStage,
  inside?: Inside,
): void {
  drawTown(c, town, ruined, far, down, inside);
  const { square } = town;
  if (ruined && square) {
    c.breach(square.x, square.z - 4, 23, 15);
    c.breach(-radius * 0.55, -radius * 0.1, 15, 10);
    c.breach(radius * 0.6, radius * 0.1, 12, 9);
    if (far) return;
    c.rubble(square.x, square.z, 9, 8, 26, 2);
    for (const s of sides) {
      c.box(s * 7.4, 0.6, radius - 4, 4.4, 1.1, 1, 0x605549);
      c.stripe(s * 7.4, 0.7, radius - 3.46, 4);
      c.box(s * 5.4, 2.1, radius - 4, 0.12, 2, 0.12, frame);
      c.box(s * 5.4, 3, radius - 3.9, 1.3, 1, 0.08, s > 0 ? yellow : orange);
    }
  } else if (!far) {
    // The town's own board at the road, and the fence that ends its first gardens.
    c.box(-8, 2.2, radius - 5, 5, 1.7, 0.2, c.paint);
    c.box(-8, 2.2, radius - 4.88, 4.4, 1.2, 0.05, bone);
    for (let i = 0; i < 4; i++) c.box(-9.5 + i, 2.2, radius - 4.84, 0.6, 0.6, 0.04, i % 2 ? trim : coal);
    for (const s of sides) {
      c.box(-8 + s * 2.2, 1.2, radius - 5, 0.2, 2.6, 0.2, frame);
      c.fence(s * 15 - 6, radius * 0.86, 4);
    }
  }
}
