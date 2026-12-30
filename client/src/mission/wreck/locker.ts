// Equipment lives on the two walls. The layout, sights, nearest rail and
// issued gun all come from the room, including after a checkpoint restore.
import { sightLabels } from '../../platform/armory.ts';
import { fragClock } from '../../platform/itemFacts.ts';
import type { RackState } from '../../rules/mission.ts';
import { selectView } from '../arms/firearmAtlas.ts';
import type { Arms } from '../arms/arms.ts';
import type { Run } from '../run.ts';
import type { G, Picture, Point } from '../render/g.ts';
import { brass, plate, seal, verdigris } from './insignia.ts';
import { black, cold, copper, dark, edge, iron, roomLight, sin, steel, warm, wire } from './kit.ts';
import { rackGate, rackSign } from './layout.ts';
import { drawGate } from './rackGate.ts';
import { cradle, inventory, stencil, type Bay } from './rackPlates.ts';
import { skin } from './skins.ts';
import { markFloor, stamp } from './stamps.ts';

const y = 1.66;
// Scale the receiver and its forks inside the cradle, never the shared pickup art or the bay.
const mountScale = 0.89;
const shadows = new WeakMap<Picture, Picture>();
function shadow(icon: Picture) {
  const old = shadows.get(icon);
  if (old) return old;
  const image = new OffscreenCanvas(icon.width, icon.height);
  const b = image.getContext('2d')!;
  b.drawImage(icon, 0, 0);
  b.globalCompositeOperation = 'source-in';
  b.fillStyle = '#25303b';
  b.fillRect(0, 0, icon.width, icon.height);
  shadows.set(icon, image);
  return image;
}

// On both sides local right means screen-right from the centre aisle. The
// origin is the collision face, with depth running away from the player.
function face(g: G, { x, z }: Bay, art: Picture, u: number, h: number, d: number, w: number, v: number) {
  const s = Math.sign(x);
  const p = (a: number, b: number): Point => [x + s * d, h + (b * v) / 2, z + s * (u + (a * w) / 2)];
  g.tile(art, p(-1, 1), p(1, 1), p(1, -1), p(-1, -1));
}

function cabinet(g: G, bay: Bay, index: number, issued: boolean) {
  const { x, z } = bay;
  const s = Math.sign(x);
  const block = (u: number, h: number, d: number, w: number, v: number, t: number, color: string) =>
    g.box(x + s * d, h, z + s * u, t, v, w, color);
  // Recessed receiver, guide channels, hinged hoods and strip lamps.
  block(0, rackGate.height / 2, 0.625, 2 * rackGate.halfBay, rackGate.height, 0.785, dark);
  block(0, 1.67, 0.212, 1.96, 2.64, 0.078, iron);
  block(0, 1.67, 0.191, 1.81, 1.39, 0.071, black);
  face(g, bay, cradle(), 0, y, 0.148, 1.78, 1.11);
  for (const hand of [-1, 1]) {
    const u = 0.935 * hand;
    block(u, 1.65, 0.119, 0.124, 3.28, 0.222, black);
    block(u, 1.65, 0.056, 0.084, 3.17, 0.091, edge);
    for (const row of [0.32, 1.04, 2.26, 2.97]) {
      block(u, row, 0.026, 0.105, 0.126, 0.048, iron);
      block(u, row, 0.009, 0.043, 0.036, 0.018, steel);
    }
    // Two forked supports rise behind the stock and barrel. The shallow
    // retention clips sit outboard of the sight and leave the readout clear.
    const hook = (bay.variant >= 8 ? 0.224 : 0.468) * mountScale * hand;
    block(hook, 1.474, 0.12, 0.071, 0.362, 0.044, dark);
    block(hook, 1.594, 0.094, 0.097, 0.088, 0.033, edge);
    block(0.46 * hand, 1.3, 0.121, 0.109, 0.161, 0.082, dark);
    block(0.46 * hand, 1.37, 0.061, 0.138, 0.042, 0.068, brass);
    block(0.46 * hand, 1.39, 0.035, 0.096, 0.048, 0.038, black);
  }
  for (const h of [1.044, 2.268]) {
    block(0, h, 0.112, 1.77, 0.101, 0.222, black);
    block(0, h, 0.017, 1.69, 0.043, 0.033, steel);
  }
  block(0, 2.175, 0.098, 1.39, 0.061, 0.114, edge);
  block(0, 2.155, 0.057, 1.31, 0.045, 0.064, '#e2fff7');
  // Gunsmith's bin and clips below each rail. Stagger the stored cells
  // and leave a few empty sockets so the damage does not tile.
  block(0, 0.525, 0.106, 1.77, 0.932, 0.177, plate);
  face(g, bay, skin('wall', index % 4), 0, 0.49, 0.013, 1.65, 0.821);
  for (let i = 0; i < 3; i++) {
    const u = (i - 1) * 0.541;
    block(u, 0.506, 0.017, 0.472, 0.562, 0.038, black);
    for (let j = 0; j < 4; j++) {
      if ((index * 3 + i * 4 + j) % 9 === 3) continue;
      const at = u + (j - 1.5) * 0.102;
      const h = (index + j) % 3 ? 0.446 : 0.398;
      block(at, h, 0.009, 0.08, 0.302, 0.035, (i + j) % 2 ? edge : iron);
      block(at, h + 0.127, -0.008, 0.073, 0.051, 0.021, i ? copper : brass);
    }
    block(u, 0.337, -0.014, 0.479, 0.057, 0.025, steel);
  }
  block(0, 0.093, 0.019, 1.779, 0.14, 0.05, black);
  face(g, bay, stamp(11), 0, 0.099, -0.013, 1.63, 0.087);
  block(0, 2.586, 0.107, 1.77, 0.532, 0.17, black);
  face(g, bay, inventory(bay, index, issued), 0, 2.58, 0.011, 1.63, 0.4075);
  block(0, 3.067, 0.137, 1.791, 0.418, 0.201, plate);
  for (let j = 0; j < 4; j++) block(0, 2.976 + 0.056 * j, 0.034, 1.45, 0.036, 0.024, black);
  block(0, 3.269, 0.125, 1.836, 0.057, 0.23, iron);
  // The emergency pair keeps the hull's existing red wash under the shelf.
  if (index === 2 || index === 3) {
    block(0, 2.878, 0.056, 1.49, 0.043, 0.089, '#ff7158');
    block(0, 0.893, 0.013, 0.64, 0.031, 0.031, '#ff7158');
  }
  markFloor(g, 0, x - s * 0.15, z, 0.64, 1.95, 0, 0.019);
}

function gantry(g: G, z: number) {
  // Route sign under a pair of cable trays, supported off the cabinet roofs.
  for (const s of [-1, 1]) {
    g.box(2.92 * s, 3.946, z, 0.19, 1.29, 0.31, plate);
    g.box(2.92 * s, 3.52, z, 0.23, 0.27, 0.433, edge);
    g.rod([2.86 * s, 3.665, z], [1.53 * s, 4.383, z], 0.099, iron, 4);
    wire(
      g,
      [
        [2.91 * s, 3.62, z],
        [2.38 * s, 3.58, z],
        [1.886 * s, 3.817, z],
        [1.43 * s, 4.28, z],
      ],
      0.038,
      black,
    );
    g.box(1.67 * s, 3.797, z, 0.1, 1.237, 0.11, steel);
    g.box(1.67 * s, 3.861, z, 0.149, 0.32, 0.193, brass);
  }
  g.box(0, 4.35, z, 6.03, 0.284, 0.421, dark);
  g.box(0, rackSign.y, z, rackSign.width, rackSign.height, rackSign.depth, iron);
  const f = z + 0.095;
  g.tile(stencil('ARMORY', warm), [-1.52, 3.675, f], [1.52, 3.675, f], [1.52, 3.105, f], [-1.52, 3.105, f]);
  for (const s of [-1, 1]) {
    g.box(s * 1.666, 3.39, f, 0.094, 0.551, 0.079, black);
    g.box(s * 1.666, 3.39, f + 0.048, 0.046, 0.469, 0.03, verdigris);
  }
  seal(g, 0, 3.39, z - 0.109, 0.26);
  g.box(0, 3.033, z, 1.71, 0.039, 0.089, cold);
}

function display(
  g: G,
  mountedIcon: typeof Arms.mountedIcon,
  bay: Bay,
  active: boolean,
  lit: boolean,
  time: number,
  steady: boolean,
) {
  const { x, z, variant, weapon, sight } = bay;
  const s = Math.sign(x);
  // A replaceable strip rides on the lower rail. It belongs to the issued
  // kit, so swapping glass never invalidates the permanent cabinet mesh.
  const lens = sightLabels(weapon, variant)[sight];
  if (lens) face(g, bay, stencil(lens.toUpperCase(), active ? warm : cold), 0, 1.046, -0.005, 0.621, 0.116);
  const art = mountedIcon(weapon, sight, undefined);
  if (art) {
    const span = (variant >= 8 ? 0.986 : 1.655) * mountScale;
    const h = (span * art.height) / art.width;
    face(g, bay, shadow(art), 0.029, y - 0.051, 0.143, span, h);
    face(g, bay, art, 0, y, active ? 0.036 : 0.079, span, h);
  }
  if (lit) g.glow(x - s * 0.074, 2.137, z, 1.002, cold, 0.157);
  if (!active) return;
  for (const side of [-1, 1]) {
    const at = z + side * 0.93;
    g.box(x - s * 0.005, y, at, 0.044, 1.08, 0.042, warm);
    g.glow(x - s * 0.069, y, at, 0.66, warm, steady ? 0.24 : 0.26 + 0.059 * sin(time * 4));
  }
  roomLight(g, x - s * 0.892, y + 0.36, z, cold, 0.52, 2.84);
}

export function drawRack(
  g: G,
  art: Pick<typeof Arms, 'mountedIcon' | 'storedFrag'>,
  rack: RackState,
  run: Pick<Run, 'frags' | 't' | 'frag'>,
  steady: boolean,
) {
  const { t: time, frags, frag } = run;
  const { broken, supply, slots, near, taken } = rack;
  const stocked = broken < 0 && frags === 0 && (!frag || frag.age >= fragClock.fuse);
  drawGate(g, art.storedFrag, supply, stocked, broken, time, steady, rack.opening);
  if (broken < 0 || !slots.length) return;
  const revision = slots.map((b) => [b.x, b.z, b.weapon, b.variant].join('/')).join(',') + ':' + taken;
  g.cache(
    'rack/lockers',
    () => {
      gantry(g, slots[0]!.z - rackSign.offset);
      slots.forEach((bay, i) => cabinet(g, bay, i, i === taken));
    },
    revision,
  );
  slots.forEach((bay, i) => {
    if (i === taken) return;
    // Only preload before the first issue. A swap preview must leave the held gun's atlas resident.
    if (i === near && taken < 0) selectView(bay.weapon, bay.sight);
    display(g, art.mountedIcon, bay, i === near, steady || broken > 0.09 + i * 0.064, time, steady);
  });
}
