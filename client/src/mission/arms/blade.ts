// The Honorblade in the hand and on the soldier who carries it, whose poses follow one another. The room owns phase.
import { artSight, bladeFoundry, type BladeState } from '../../platform/armory.ts';
import type { bladeOutfit } from '../crew/bladeOutfit.ts';
import { draw, type Pen, canvas } from '../crew/pen.ts';
import { rack } from '../crew/rack.ts';
import { inflated } from '../fetch.ts';
import type { G } from '../render/g.ts';
import { fill, repainted } from '../render/repainted.ts';
import type { Run } from '../run.ts';
import type { Edges } from '../scene/screen.ts';
import { mountEdge, soldierEdge } from './bladeProfile.ts';
import { bladeImpact, bladeView, striking } from './bladeReach.ts';
import { paintCut, cutBox } from './bladeMargin.ts';
import { accents, bladeAtlas, type Lean } from './bladeAtlas.ts';
import { firearmIcon } from './firearmAtlas.ts';
import { gait } from './firearmMotion.ts';
import { grip } from './traversal.ts';
import type { WeaponState } from './guns.ts';

let atlas: ReturnType<typeof bladeAtlas>;
let pending: Promise<void> | undefined;
async function open() {
  atlas = bladeAtlas(await inflated('mission/arms/blade'));
}
export function loadBlade() {
  return (pending ??= open());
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

// The old camera cut through the point. Continue the glowing edge at its drawn slope and taper the spine
// into it, using the colours of that cel. The two lower guards already have their points.
const POINT = 10;
export function bladePoint(pixels: Uint32Array, ramp: Uint32Array, tip: Uint32Array) {
  const first = pixels.subarray(0, 192);
  tip.fill(0);
  tip.set(first, POINT * 192);
  if (!first.some(Boolean)) return;
  const rim = ramp[17]!,
    glow = ramp[22]!,
    edge = ramp[23]!;
  const line = pixels.subarray(192, 384);
  const left = line.indexOf(edge);
  const next = pixels.subarray(16 * 192, 17 * 192).indexOf(edge);
  if (left < 0 || next < 0) return;
  const width = line.lastIndexOf(rim) - left + 1;
  const slope = (next - left) / 15;
  const base = first.includes(edge) ? first.indexOf(edge) : left - Math.round(slope);
  tip[POINT * 192 + base] = edge;
  for (let y = 0; y < POINT; y++) {
    const start = y * 192 + base - Math.round((POINT - y) * slope);
    const span = Math.round((width * (y + 1)) / POINT);
    tip[start - 1] = glow;
    tip[start] = edge;
    for (let i = 1; i < span; i++) tip[start + i] = line[left + i]!;
    if (span > 1) tip[start + span - 1] = rim;
  }
}

// The forward guard already lowers the point by half a screen. Use only
// the step around the sprint's baseline, so a landing never adds a second
// full drop. Keep the grip and edge on the same pixel grid.
export function lowGuardOffset(state: WeaponState, lower: number) {
  const level = Math.min(1, lower / 12);
  const running = state.sprint && (state.walk ?? 0) > 0.05 && !state.steady;
  const crouched = state.motion?.kind === 'ground' && state.motion.low;
  const [x, y] = running || crouched ? gait(state) : [0, 0];
  const [tx, ty] = grip({ ...state, gun: null, action: 'idle', aim: 0 });
  const stride = running ? y - 18 : y;
  return [
    Math.max(-4, Math.min(4, Math.round((x + tx) / 2))),
    Math.min(13, Math.round(6 * level + (stride + ty) / 2)),
  ] as const;
}

function firstPerson() {
  const cut = surface(cutBox.w, cutBox.h);
  const indexed = new Uint32Array(192 * 108);
  const indices = Uint32Array.from({ length: 256 }, (_, index) => index);
  const blade = surface(192, 108),
    flash = surface(120, 120);
  const ready = canvas(196, 108 + POINT + 4).getContext('2d')!;
  ready.imageSmoothingEnabled = false;
  const point = ready.createImageData(192, POINT + 1);
  const tip = new Uint32Array(point.data.buffer);
  let padded = -1;
  let strike: [number, number] | undefined;
  let ink = '',
    ramp: Uint32Array;
  return (ctx: Pen, state: WeaponState, edge: Edges, move: BladeState) => {
    const foundry = bladeFoundry(state);
    const tone = state.tone;
    const hand = tone === 'Bionic' ? 6 : typeof tone === 'number' ? tone : 2;
    const steady = !!state.steady;
    const pattern = move.melee && move.melee !== 'honorblade' ? move.melee : undefined;
    const id = foundry + hand + steady + (pattern ?? '');
    if (ink !== id) {
      ink = id;
      ramp = atlas.handRamp(hand, foundry, steady);
      blade.frame = flash.frame = cut.frame = -1;
      padded = -1;
    }
    const shown = atlas.stepped(move);
    const { key, carry } = atlas.sample(shown, !steady && (state.walk ?? 0) > 0.05, steady ? 0 : (state.time ?? 0));
    const attack = striking(key);
    if (attack || pattern) {
      if (cut.frame !== key) {
        atlas.front(indexed, key, hand, indices);
        paintCut(cut.pixels, indexed, key, ramp, hand === 6, !pattern);
        strike = pattern ? mountEdge(cut.pixels, indexed, key, ramp, pattern) : undefined;
        if (!attack) {
          const { w, top, left } = cutBox;
          for (let y = 0; y < 108; y++) {
            const offset = (top + y) * w + left + 192;
            cut.pixels.fill(cut.pixels[offset - 1]!, offset, offset + 4);
          }
          const start = (top + 107) * w + left;
          for (let i = 1; i <= 4; i++) cut.pixels.copyWithin(start + i * w, start, start + 196);
        }
        cut.post();
        cut.frame = key;
      }
    } else if (blade.frame !== key) {
      atlas.front(blade.pixels, key, hand, ramp);
      blade.post();
      blade.frame = key;
    }
    const view = bladeView(edge, key, pattern ? strike : undefined);
    const lunge = shown.action === 'sprint' && shown.p === 0 && key !== 0;
    const [dx, dy] = attack
      ? [0, 0]
      : lunge || (carry && key !== 0)
        ? lowGuardOffset(state, shown.lower!)
        : carry
          ? [carry[0] / 3, carry[1] / 3]
          : [0, 0];
    if (attack || pattern) {
      const sx = view.width / 192,
        sy = view.height / 108;
      ctx.drawImage(
        cut.pen.canvas,
        view.x + Math.round(dx * sx) - Math.round(cutBox.left * sx),
        view.y + Math.round(dy * sy) - Math.round(cutBox.top * sy),
        Math.round(cutBox.w * sx),
        Math.round(cutBox.h * sy),
      );
    } else {
      // Four texels of wrist beyond the edges cover the full stride. Only a new pose needs painting.
      if (padded !== key) {
        const source = blade.pen.canvas;
        bladePoint(blade.pixels, ramp, tip);
        ready.clearRect(0, 0, ready.canvas.width, ready.canvas.height);
        ready.drawImage(source, 0, POINT);
        ready.putImageData(point, 0, 0);
        ready.drawImage(source, 191, 0, 1, 108, 192, POINT, 4, 108);
        ready.drawImage(ready.canvas, 0, POINT + 107, 196, 1, 0, POINT + 108, 196, 4);
        padded = key;
      }
      const sx = view.width / 192,
        sy = view.height / 108;
      const x = view.x + Math.round(dx * sx);
      const y = view.y + Math.round(dy * sy) - Math.round(POINT * sy);
      ctx.drawImage(ready.canvas, x, y, Math.round(ready.canvas.width * sx), Math.round(ready.canvas.height * sy));
    }
    const age = atlas.impactAge(move);
    if (!steady && age !== undefined && age >= 0 && age < 120) {
      const frame = Math.floor(age / 24);
      if (flash.frame !== frame) {
        atlas.impact(flash.pixels, frame, foundry);
        flash.post();
        flash.frame = frame;
      }
      const [x, y] = bladeImpact(edge, move.action);
      ctx.drawImage(flash.pen.canvas, x - 80, y - 80, 160, 160);
    }
  };
}
/** How far the view leans with the blade now, or nothing. The view asks from the first frame, before the blade has
 *  loaded. */
export function bladeLean(move: BladeState | undefined): Lean | undefined {
  const loaded = atlas as typeof atlas | undefined;
  return move && loaded?.sample(loaded.stepped(move), false, 0).lean;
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

/** A soldier with the blade out, which each one drawn keeps their own of, on the same foot pivot as fieldPlayer's. The
 *  colour table is refreshed only on changes of appearance. */
export function bladeSoldier() {
  const picture = repainted(96, 80);
  const tags = new Uint8Array(96 * 80);
  const sheet = new Uint8Array(tags.length);
  let steelInks: Uint32Array;
  let ink = '',
    sample = '',
    ramp: ReturnType<typeof atlas.bodyRamp>,
    previous: ReturnType<typeof bladeOutfit> | undefined,
    oldIcon: ImageBitmap | undefined;
  return (
    run: Run,
    move: BladeState,
    { look: dir, walking }: { look: number; walking: boolean },
    skin: number,
    steel: boolean,
    steady: boolean,
    boostPack: boolean,
    dress: ReturnType<typeof bladeOutfit>,
    world?: G,
  ) => {
    const foundry = bladeFoundry(run);
    const weapon = run.armory;
    const icon = weapon && firearmIcon(weapon.weapon, artSight(weapon), false, weapon.skin);
    const refills = run.heavy?.pack;
    const occupied = !run.gun || refills !== undefined || boostPack;
    const pattern = move.melee && move.melee !== 'honorblade' ? move.melee : undefined;
    const id = foundry + skin + steel + steady + occupied + (pattern ?? '');
    if (ink !== id || icon !== oldIcon) {
      oldIcon = icon;
      ink = id;
      sample = '';
      if (pattern) steelInks = atlas.handRamp(skin, foundry, steady);
      ramp = atlas.bodyRamp(steel ? 6 : skin, skin, foundry, steady, occupied ? null : icon ? rifle(icon) : undefined);
    }
    const { row, index, clip } = atlas.sample(atlas.stepped(move), walking, steady ? 0 : run.t);
    const age = atlas.impactAge(move);
    const spark = !steady && age !== undefined && age >= 0 && age < 120 ? Math.floor(age / 30) : -1;
    const stamp = [row, dir, spark, !!world, refills, boostPack].join('/');
    if (stamp !== sample || previous !== dress) {
      previous = dress;
      let point = spark >= 0 && atlas.contact(clip, dir);
      fill(
        picture,
        (pixels) => {
          atlas.soldier(pixels, row, dir, ramp, tags, pattern ? sheet : undefined);
          if (pattern) {
            const tip = soldierEdge(pixels, tags, sheet, steelInks, pattern);
            if (point && tip) point = tip;
          }
          const step = clip === 'walk' ? atlas.mount.walkIndex[index]! : -1;
          const visibleHead = dress(pixels, tags, dir, atlas.mount.offsets[row * 8 + dir]!, step, refills);
          if (boostPack && refills === undefined)
            rack(pixels, dir, run.gun, clip === 'walk' ? 'walk' : 'idle', Math.max(0, step), visibleHead);
        },
        point
          ? (pen) => {
              if (point) contact(pen, point, spark, accents[foundry]);
            }
          : undefined,
      );
      world?.dirty(picture);
      sample = stamp;
    }
    return picture;
  };
}

type HipPose = { dir: number; step: number; clip: string; index: number };

/** How far the hip has moved from the planted pose: by walk step, 0 to 11, or by Sprint frame, 0 to 15. */
export function hipBob({ step: walk, clip, index }: HipPose): readonly [number, number] {
  if (walk >= 0)
    return [[0, 0, 1, 1, 1, 1, 0, 0, -1, -1, -1, -1][walk]!, [0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, -1][walk]!];
  // The Sprint cels' own head bob, on the walk rows' baseline: the walk rows match the walk cels' bob the same way.
  return [0, clip === 'Sprint' ? [0, 2, 2, 1, 0, -1, -1, 0][index % 8]! : 0];
}

/** The compact belt mount, painted into a soldier's 96 by 80 pixels: it rides the R5 soldier's hip and bobs with the
 *  soldier's own body. Reverse side views hide the handle behind the soldier's coat. */
export function beltHilt(pixels: Uint32Array, run: Run, pose: HipPose) {
  const { dir } = pose;
  if (dir > 4 || run.blade || !run.gun) return;
  const { mounts, hipIndex } = atlas.mount;
  const ramp = atlas.hiltRamp(bladeFoundry(run));
  const [dx, dy, stamp] = mounts[hipIndex[dir]!]!;
  const [bx, by] = hipBob(pose);
  const x = [40, 42, 48, 54, 56][dir]! - dx + bx;
  const y = 42 - dy + by;
  for (const [i, line] of stamp.entries()) {
    // The emitter bands fit on the same belt mount as the stowed blade.
    const band =
      run.melee === 'cleaver'
        ? i === 5 || i === 7
        : run.melee === 'shiv'
          ? i === 11
          : run.melee === 'estoc'
            ? i === 4
            : false;
    for (const [j, code] of [...line].entries()) {
      const ink = ramp[band && code !== '#' && code !== '.' ? 'e' : code];
      if (ink) pixels[(y + i) * 96 + x + j] = ink;
    }
  }
}
