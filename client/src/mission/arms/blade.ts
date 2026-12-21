// Honorblade R5 uses authored hand sprites and the same indexed poses in
// the field and in the camera that follows the soldier. The room owns phase.
import type { BladeState, Foundry } from '../../platform/armory.ts';
import type { bladeOutfit } from '../crew/bladeOutfit.ts';
import { draw, type Pen, canvas } from '../crew/pen.ts';
import { rack } from '../crew/rack.ts';
import { artBytes } from '../fetch.ts';
import type { G } from '../render/g.ts';
import type { Run } from '../run.ts';
import type { Edges } from '../scene/screen.ts';
import { ease } from '../scene/shared.ts';
import { accents, bladeAtlas } from './bladeAtlas.ts';
import { firearmIcon } from './firearmAtlas.ts';
import type { WeaponState } from './guns.ts';

let atlas: ReturnType<typeof bladeAtlas>;
let pending: Promise<void> | undefined;
async function open() {
  const stream = new Blob([await artBytes('mission/arms/blade')])
    .stream()
    .pipeThrough(new DecompressionStream('deflate'));
  atlas = bladeAtlas(await new Response(stream).arrayBuffer());
}
export function loadBlade() {
  return (pending ??= open());
}

function faction(state: Pick<WeaponState, 'armory' | 'gun'>): Foundry {
  const gun = state.gun;
  return state.armory?.foundry ?? (gun === 'Dorset' || gun === 'Saturnian' || gun === 'Jovian' ? gun : 'Crimson');
}

export function bladeTravel(state: BladeState) {
  const { action, p } = state;
  if (action === 'quick') return Math.min(p, 1 - p) / 0.16;
  if (action === 'draw') return p / 0.25;
  if (action === 'sheathe') return (1 - p) / 0.25;
  return 1;
}

function surface(width: number, height: number) {
  const pen = canvas(width, height).getContext('2d')!;
  const image = pen.createImageData(width, height);
  const pixels = new Uint32Array(image.data.buffer);
  return { pen, pixels, post: () => pen.putImageData(image, 0, 0), frame: -1 };
}

// A held blade crosses the top, right and bottom of its drawing. A swing
// can cross all four edges. Crop outside the viewport, keeping the hand
// low at rest and the contact and spark together at the eye during a cut.
export function bladeView(edge: Pick<Edges, 'w' | 'h'>, move: BladeState) {
  const scale = Math.max(edge.w / 768, edge.h / 432);
  const width = Math.round(768 * scale);
  const height = Math.round(432 * scale);
  const { action, p, linkIn, linkOut, settleMs } = move;
  let strike = 0;
  if (action === 'quick') strike = 1;
  else if (settleMs !== undefined) strike = 1 - ease(settleMs / 125);
  else if (action !== 'idle' && action !== 'draw' && action !== 'sheathe') {
    strike = ease(Math.min(linkIn ? 1 : p / 0.24, linkOut ? 1 : (1 - p) / 0.2));
  }
  const anchor = 1 - strike / 2;
  return { x: Math.round((edge.w - width) * anchor), y: Math.round((edge.h - height) * anchor), width, height };
}

function firstPerson() {
  const blade = surface(576, 324),
    flash = surface(120, 120);
  let ink = '',
    ramp: Uint32Array;
  return (ctx: Pen, state: WeaponState, edge: Edges, move: BladeState) => {
    const foundry = faction(state);
    const tone = state.tone ?? state.skin;
    const hand = tone === 'Bionic' ? 6 : typeof tone === 'number' ? tone : 2;
    const steady = !!state.steady;
    const id = foundry + hand + steady;
    if (ink !== id) {
      ink = id;
      ramp = atlas.handRamp(hand, foundry, steady);
      blade.frame = flash.frame = -1;
    }
    const shown = atlas.stepped(move);
    const { key } = atlas.sample(shown, !steady && (state.walk ?? 0) > 0.05, steady ? 0 : (state.time ?? 0));
    if (blade.frame !== key) {
      atlas.front(blade.pixels, key, hand, ramp);
      blade.post();
      blade.frame = key;
    }
    const view = bladeView(edge, shown);
    ctx.drawImage(blade.pen.canvas, view.x, view.y, view.width, view.height);
    const age = move.impactMs;
    if (!steady && age !== undefined && age >= 0 && age < 120) {
      const frame = Math.floor(age / 24);
      if (flash.frame !== frame) {
        atlas.impact(flash.pixels, frame, ramp);
        flash.post();
        flash.frame = frame;
      }
      ctx.drawImage(flash.pen.canvas, edge.x + 304, edge.y + 136, 160, 160);
    }
  };
}
let first: ReturnType<typeof firstPerson> | undefined;
export function drawBlade(ctx: Pen, state: WeaponState, edge: Edges) {
  if (state.blade) (first ??= firstPerson())(ctx, state, edge, state.blade);
}

function rifle(icon: ImageBitmap) {
  const pen = canvas(128, 56).getContext('2d', { willReadFrequently: true })!;
  pen.imageSmoothingEnabled = false;
  pen.drawImage(icon, 0, 0, 128, 56);
  return new Uint32Array(pen.getImageData(0, 0, 128, 56).data.buffer);
}

const shards = [
  [-23, 2],
  [13, -9],
  [-5, 13],
  [7, 8],
  [5, -13],
  [-8, -8],
  [18, -1],
  [-4, -11],
  [-14, 8],
] as const;
function contact(pen: Pen, [x, y]: [number, number], frame: number, accent: string) {
  const [, line] = draw(pen);
  const reach = [0.32, 0.75, 1, 1.18][frame]!;
  const tail = [0, 0.32, 0.79, 1.08][frame]!;
  for (const [i, [dx, dy]] of shards.entries()) {
    if (frame > 2 && i % 2 === 1) continue;
    line(
      frame === 0 ? '#f4fcff' : i % 2 === 0 ? '#bedaf3' : accent,
      Math.round(x + dx * 0.52 * tail),
      Math.round(y + dy * 0.52 * tail),
      Math.round(x + dx * 0.52 * reach),
      Math.round(y + dy * 0.52 * reach),
    );
  }
}

// Refresh the colour table only on changes of appearance. In combat one
// 96 × 80 surface remains resident, with the same foot pivot as fieldPlayer.
function thirdPerson() {
  const body = surface(96, 80);
  const tags = new Uint8Array(96 * 80);
  let ink = '',
    sample = '',
    ramp: ReturnType<typeof atlas.bodyRamp>,
    previous: ReturnType<typeof bladeOutfit> | undefined,
    oldIcon: ImageBitmap | undefined;
  return (
    run: Run,
    move: BladeState,
    dir: number,
    skin: number,
    steel: boolean,
    steady: boolean,
    pack: boolean,
    dress: ReturnType<typeof bladeOutfit>,
    world?: G,
  ) => {
    const foundry = faction(run);
    const weapon = run.armory;
    const icon = weapon && firearmIcon(weapon.weapon, weapon.sight);
    const id = foundry + skin + steel + steady + pack;
    if (ink !== id || icon !== oldIcon) {
      oldIcon = icon;
      ink = id;
      sample = '';
      ramp = atlas.bodyRamp(steel ? 6 : skin, skin, foundry, steady, pack ? null : icon ? rifle(icon) : undefined);
    }
    const { row, index, clip } = atlas.sample(atlas.stepped(move), run.walk > 0.05, steady ? 0 : run.t);
    const age = move.impactMs;
    const spark = !steady && age !== undefined && age >= 0 && age < 120 ? Math.floor(age / 30) : -1;
    const stamp = [row, dir, spark, !!world].join('/');
    if (stamp !== sample || previous !== dress) {
      previous = dress;
      atlas.soldier(body.pixels, row, dir, ramp, tags);
      const step = clip === 'walk' ? atlas.mount.walkIndex[index]! : -1;
      const visibleHead = dress(body.pixels, tags, dir, atlas.mount.offsets[row * 8 + dir]!, step);
      if (pack) rack(body.pixels, dir, run.gun, clip === 'walk' ? 'walk' : 'idle', Math.max(0, step), visibleHead);
      body.post();
      const point = atlas.contact(clip, dir);
      if (spark >= 0 && point) contact(body.pen, point, spark, accents[foundry]);
      world?.dirty(body.pen.canvas);
      sample = stamp;
    }
    return body.pen.canvas;
  };
}

let third: ReturnType<typeof thirdPerson> | undefined;
export function bladeSoldier(
  run: Run,
  move: BladeState,
  dir: number,
  skin: number,
  steel: boolean,
  steady: boolean,
  pack: boolean,
  dress: ReturnType<typeof bladeOutfit>,
  world?: G,
) {
  return (third ??= thirdPerson())(run, move, dir, skin, steel, steady, pack, dress, world);
}

type HipPose = { dir: number; step: number; clip: string; index: number };

/** How far the hip has moved from the planted pose: by walk step, 0 to 11, or by Sprint frame, 0 to 15. */
export function hipBob({ step: walk, clip, index }: HipPose): readonly [number, number] {
  if (walk >= 0)
    return [[0, 0, 1, 1, 1, 1, 0, 0, -1, -1, -1, -1][walk]!, [0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, -1][walk]!];
  // The Sprint cels' own head bob, on the walk rows' baseline: the walk rows match the walk cels' bob the same way.
  return [0, clip === 'Sprint' ? [0, 2, 2, 1, 0, -1, -1, 0][index % 8]! : 0];
}

/** The compact belt mount rides the R5 soldier's hip and bobs with the soldier's own body.
 * Reverse side views hide the handle behind the soldier's coat. */
export function beltHilt(ctx: Pen, run: Run, pose: HipPose) {
  const { dir } = pose;
  if (dir > 4 || run.blade || !run.gun) return;
  const { mounts, hipPaint, hipIndex } = atlas.mount;
  const [dx, dy, stamp] = mounts[hipIndex[dir]!]!;
  const [bx, by] = hipBob(pose);
  const x = [40, 42, 48, 54, 56][dir]! - dx + bx;
  const y = 42 - dy + by;
  ctx.save();
  for (const [i, line] of stamp.entries())
    for (let j = 0; j < line.length; j++) {
      const code = line[j]!;
      if (code === '.') continue;
      ctx.fillStyle = code === 'e' ? accents[faction(run)] : hipPaint[code]!;
      ctx.fillRect(x + j, y + i, 1, 1);
    }
  ctx.restore();
}
