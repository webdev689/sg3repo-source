// The gun pack the mission plays, as it is pinned: its table whole, its tiles on its sheets, its every picture drawn.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import sharp from 'sharp';
import { FOUNDRY_MODELS, weaponStats, type ArmoryState, type Foundry } from '../../../../shared/armory.ts';
import { ART } from '../../platform/art.ts';
import { artSight } from '../../platform/armory.ts';
import { active, loadFirearms, selectView, type Firearm, type GunAtlas, type Tile } from './firearmAtlas.ts';
import { firing } from './firearmMotion.ts';
import { drawFirearm } from './firearms.ts';
import { sightFor } from './sights.ts';

// The cel, and the rows of it the bake draws, eight of them below the screen.
const [WIDE, HIGH, BAKED] = [192, 108, 116];
const models = Object.entries(FOUNDRY_MODELS).flatMap(([foundry, names]) =>
  names.map((weapon, i) => ({ foundry: foundry as Foundry, weapon, frames: [2 * i, 2 * i + 1] })),
);
type Gun = GunAtlas[string];
type Layer = Pick<Firearm, 'held' | 'aim' | 'shot' | 'poses'>;
const cels = ({ held, aim, shot, poses }: Layer) => [held, aim, ...shot.flat(), ...poses];
const sum = (ms: readonly number[]) => ms.reduce((all, n) => all + n, 0);

const decoded = (picture: string) => sharp(Buffer.from(picture, 'base64')).ensureAlpha().raw();
/** A gun's sheet: its size, and how solid a tile laid on the cel is at a pixel of it. */
async function inked({ sheet, at }: Gun) {
  const { data, info } = await decoded(sheet).toBuffer({ resolveWithObject: true });
  const alpha = ([tile, left, top]: Tile, x: number, y: number) => {
    const [u, v, w, h] = at[tile]!;
    const [i, j] = [x - left, y - top];
    return i < 0 || j < 0 || i >= w || j >= h ? 0 : data[4 * ((v + j) * info.width + u + i) + 3]!;
  };
  return { info, alpha };
}

/** Holds one view's table: its layers alike, a shot and two reloads whole, and what the weapon's own figures say. */
function whole(where: string, view: Firearm, frames: readonly number[], jovian: boolean) {
  const { ms, total, kick, bursts, reload, hands, optic, fluid, turns } = view;
  assert.equal(hands.length, 7, where);
  assert.equal(sum(ms), total, where);
  for (const side of [0, 1] as const) {
    assert.deepEqual(
      kick[side].map((thrown) => thrown.length),
      [ms.length, ms.length],
      where + ' kick',
    );
    assert.deepEqual(
      bursts[side].map((burst) => burst.length),
      [ms.length, ms.length, ms.length],
      where + ' flash',
    );
    // A turned gun's strip turns with it: the resting picture's comes first, then each exposure's.
    const strips = jovian ? (turns ? 1 + ms.length : 1) : undefined;
    assert.equal(fluid?.[side].length, strips, where + ' strip');
    const load = reload[side];
    assert.equal(Math.round(load.total), Math.round(1000 * weaponStats(frames[side]!).reload), where + ' reload');
    assert.ok(Math.abs(sum(load.ms) - load.total) < 0.01 * load.ms.length, where + ' reload');
    assert.equal(load.cells.length, load.ms.length, where + ' reload');
    for (const cell of load.cells) assert.ok(view.poses[cell], where + ' reload picture ' + cell);
  }
  for (const { shot, poses } of [view, ...hands, ...(optic ? [optic] : [])]) {
    assert.deepEqual([shot[0].length, shot[1].length], [ms.length, ms.length], where + ' shot');
    assert.equal(poses.length, view.poses.length, where + ' poses');
  }
  // Down the sights glass may hide the whole gun, and a long gun's arm is off the screen.
  assert.ok(view.held && hands.every((arm) => arm.held) && (view.aim || optic?.aim), where + ' at rest');
}

/** Holds each texel of a view's charge strips: a level and a colour it can be drawn by, and its place on the gun. */
function sound(where: string, view: Firearm, alpha: Awaited<ReturnType<typeof inked>>['alpha']) {
  for (const side of [0, 1] as const)
    for (const [picture, strip] of (view.fluid?.[side] ?? []).entries()) {
      const shown = ({ held, aim, shot }: Layer) => (picture ? shot[side][picture - 1] : side ? aim : held);
      // Warden's, Undertow's and Oracle's strips also hold the lights of a glass sight, which is drawn over them, so
      // a texel may lie on either.
      const under = [shown(view), view.optic && shown(view.optic)].filter((cel) => !!cel);
      assert.equal(strip.length % 3, 0, where);
      for (let i = 0; i < strip.length; i += 3) {
        const [texel, level, colour] = strip.slice(i, i + 3) as [number, number, number | null];
        const [x, y] = [texel % WIDE, Math.floor(texel / WIDE)];
        const at = `${where} strip ${side} ${picture}, texel ${x}, ${y}`;
        assert.ok(Number.isInteger(texel) && y >= 0 && y < BAKED, at);
        // The blended edge of a turned picture has no colour, and is passed over.
        if (colour === null && picture) continue;
        assert.ok(colour !== null && Number.isInteger(colour) && colour >= 0 && colour <= 0xffffff, at);
        assert.ok(level >= 1 && level <= 100, at);
        assert.ok(
          under.some((cel) => alpha(cel, x, y)),
          at + ' is off the gun',
        );
      }
    }
}

const laid: number[][] = [];
const sheet = { close() {} };
const refined = new Map<string, readonly number[]>();
let firstPlate: readonly number[] | undefined;
const transforms: number[][] = [];
let strokes = 0;
const pixels = (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4), width, height });
const pen = {
  canvas: {},
  drawImage(from: unknown, ...box: number[]) {
    if (from === sheet) laid.push(box);
    if (active?.ready && from === active.ready.image) {
      const source = refined.get(box.slice(0, 4).join());
      assert.ok(source, 'unknown refined tile');
      assert.deepEqual(box.slice(6), source.slice(2), 'fine tile keeps its logical dimensions');
      firstPlate ??= source;
      laid.push([...source, ...box.slice(4)]);
    }
  },
  getImageData: (_x: number, _y: number, w: number, h: number) => pixels(w, h),
  createImageData: pixels,
  putImageData() {},
  save() {},
  restore() {},
  beginPath() {},
  moveTo() {},
  lineTo() {},
  arc() {},
  closePath() {},
  fill() {
    strokes++;
  },
  stroke() {
    strokes++;
  },
  transform(...matrix: number[]) {
    transforms.push(matrix);
  },
  fillRect() {},
  clearRect() {},
  scale() {},
  translate() {},
} as unknown as OffscreenCanvasRenderingContext2D;

/** Draws a view at rest, at every exposure of a shot and through both reloads, with every count of rounds and arm in
 *  turn, and holds that each shows the gun or its sight, and that no picture of a shot is passed over. */
function drawn(
  where: string,
  gun: Gun,
  view: Firearm,
  kits: readonly ArmoryState[],
  shows: (box: number[]) => boolean,
) {
  const selected = sightFor(kits[0]!.weapon, view, view === gun.views[0]);
  assert.ok(selected, where);
  const region = (cel: Tile, aim: boolean) => {
    const [u, t, w, h] = gun.at[cel[0]]!;
    const cut = aim && selected.kind === 'iron' ? Math.max(0, selected.mount - cel[2]) : 0;
    return [u, t + cut, w, h - cut].join();
  };
  const bodies = new Set([view.aim, ...view.shot[1]].flatMap((cel) => (cel ? [region(cel, true)] : [])));
  const baked = new Set(
    [view.optic?.aim, ...(view.optic?.shot[1] ?? [])].flatMap((cel) => (cel ? [region(cel, false)] : [])),
  );
  const own = new Set([...cels(view), ...(view.optic ? cels(view.optic) : [])].map((cel) => cel && region(cel, false)));
  const draw = (
    armory: ArmoryState,
    state: { action: string; aim?: number; age?: number; steady?: boolean },
    arm = 0,
  ) => {
    laid.length = transforms.length = strokes = 0;
    firstPlate = undefined;
    const weapon = { gun: armory.foundry, armory, aim: 0, time: 0, ...state };
    drawFirearm(pen, weapon, arm % 7, 'Idle', 0);
    if (state.action === 'reload') {
      const { frame, reloadCel } = firing(weapon, view);
      const pose = view.poses[view.reload[frame].cells[reloadCel]!]!;
      assert.equal(firstPlate, gun.at[pose[0]], where + ' reload must draw the exact pose from the fine sheet');
      assert.deepEqual(laid[0]?.slice(4, 6), pose.slice(1), where + ' reload anchor');
    }
    const aim = !!state.aim;
    assert.equal(transforms.length, Number(aim), where + ' sight count');
    assert.equal(strokes > 0, aim, where + ' draws sight geometry only during ADS');
    if (aim) {
      assert.ok(
        laid.every((box) => !baked.has(box.slice(0, 4).join())),
        where + ' double sight',
      );
      const [a, b, , , x, y] = transforms[0]!;
      assert.ok([a, b, x, y].every(Number.isFinite), where + ' sight transform');
      if (state.steady || state.action === 'idle') assert.deepEqual([x, y], [96, view.turns ? 62 : 54], where);
    }
    const shown = laid.filter((box) => (aim ? bodies : own).has(box.slice(0, 4).join()));
    // A scope or tilted pistol can fill the view, leaving only its procedural sight visible.
    if (!aim || !view.optic) assert.ok(shown.some(shows), where + ' shows no gun');
    if (aim && view.aim && (state.steady || state.action === 'idle'))
      assert.ok(shown.some(shows), where + ' missing receiver');
    return shown.map((box) => box.slice(0, 4).join());
  };
  const kit = kits.reduce((most, other) => (other.mag > most.mag ? other : most));
  for (const aim of [0, 1] as const)
    for (let rounds = 0; rounds <= kit.mag; rounds++) {
      draw({ ...kit, rounds }, { action: 'idle', aim }, rounds);
      for (const [tick, held] of view.ms.entries()) {
        const shot = (sum(view.ms.slice(0, tick)) + held / 2) / 1000;
        const fired = { action: 'fire', aim, age: shot };
        const got = draw({ ...kit, rounds, shot }, fired, tick);
        for (const cel of [view.shot[aim][tick], !aim && view.optic?.shot[aim][tick]])
          assert.ok(!cel || got.includes(region(cel, !!aim)), `${where} aim ${aim} never shows exposure ${tick}`);
        draw({ ...kit, rounds, shot }, { ...fired, steady: true }, tick);
      }
    }
  for (const loading of kits)
    for (let tick = 0; tick < 60 * loading.reload; tick++)
      draw({ ...loading, rounds: 0 }, { action: 'reload', age: tick / 60 }, tick);
}

const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  const atlas = JSON.parse(readFileSync(resolve(stage, ART['mission/arms/firearms'][0]), 'utf8')) as GunAtlas;

  test('the gun pack holds each gun whole: every sight, seven arms, a shot and both reloads', () => {
    assert.deepEqual(Object.keys(atlas).sort(), models.map(({ weapon }) => weapon).sort());
    let count = 0;
    for (const { foundry, weapon, frames } of models) {
      const { views } = atlas[weapon]!;
      // Irons, the red dot, the 2x and, on a sniper, the long scope, which Longwatch carries for its irons.
      const scoped = frames[0] === 4;
      const zooms = [weapon === 'Longwatch' ? 2.25 : 1, 1, 2, ...(scoped ? [2.25] : [])];
      const fitted = zooms.map((_, sight) => artSight({ foundry, variant: frames[0]!, sight, tuning: {} }));
      assert.deepEqual(
        fitted.map((view) => views[view]?.zoom),
        zooms,
        weapon,
      );
      assert.equal(views.length, new Set(fitted).size, weapon);
      for (const [sight, view] of views.entries()) {
        const where = `${weapon} view ${sight}`;
        count++;
        const kind =
          view.zoom === 2.25
            ? 'scope'
            : view.zoom === 2
              ? 'optic'
              : sight
                ? 'reflex'
                : frames[0] === 8
                  ? 'projection'
                  : 'iron';
        const sightPlan = sightFor(weapon, view, sight === 0);
        assert.equal(sightPlan?.kind, kind, where);
        assert.equal(sightPlan?.maker, foundry, where);
        whole(where, view, frames, foundry === 'Jovian');
        // A stock handgun's mark, which it projects as it is aimed, is a layer of its own as a glass sight is.
        const marked = sight > 0 || weapon === 'Longwatch' || frames[0] === 8;
        assert.equal(!!view.optic, marked, where + ' sight layer');
        assert.equal(!!view.glass, view.zoom === 2.25, where + ' scope glass');
      }
    }
    assert.equal(count, 63);
  });

  test('every ready exposure has a painted receiver and keeps its live charge texels', async () => {
    for (const [name, gun] of Object.entries(atlas)) {
      const { data, info } = await decoded(gun.sheet).toBuffer({ resolveWithObject: true });
      const end = Math.max(...gun.at.map(([, y, , h]) => y + h));
      const bodies = new Set<number>();
      for (const view of gun.views) {
        for (const [i, part] of [view.held, ...view.shot[0]].entries()) {
          if (!part) continue;
          const [id, x, y] = part;
          bodies.add(id);
          const source = gun.ready?.[id];
          assert.ok(source, name + ' missing painted exposure ' + id);
          const [u, v] = source;
          const [a, b, w, h] = gun.at[id]!;
          assert.ok(u >= 0 && v >= end && u + 2 * w <= info.width && v + 2 * h <= info.height, name);
          const strip = view.fluid?.[0][view.turns ? i : 0] ?? [];
          for (let j = 0; j < strip.length; j += 3) {
            const p = strip[j]!,
              dx = (p % WIDE) - x,
              dy = Math.floor(p / WIDE) - y;
            if (dx < 0 || dy < 0 || dx >= w || dy >= h) continue;
            const native = data.readUInt32LE(4 * ((b + dy) * info.width + a + dx));
            for (const d of [0, 1, info.width, info.width + 1])
              assert.equal(
                data.readUInt32LE(4 * ((v + dy * 2) * info.width + u + dx * 2 + d)),
                native,
                name + ' charge texel ' + p,
              );
          }
        }
      }
      assert.deepEqual(new Set(Object.keys(gun.ready!).map(Number)), bodies, name);
    }
  });

  test('every tile of the gun pack is on its sheet, and every texel of a charge strip on the gun', async () => {
    for (const [weapon, gun] of Object.entries(atlas)) {
      const { info, alpha } = await inked(gun);
      for (const [x, y, w, h] of gun.at)
        assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= info.width && y + h <= info.height, weapon);
      for (const [sight, view] of gun.views.entries()) {
        const where = `${weapon} view ${sight}`;
        for (const [icon, wide] of [
          [view.icon, 128],
          [view.icon64, 64],
        ] as const) {
          const { width, height } = await sharp(Buffer.from(icon, 'base64')).metadata();
          assert.deepEqual([width, height], [wide, (wide * 7) / 16], where + ' side view');
        }
        for (const cel of [view, ...view.hands, ...(view.optic ? [view.optic] : [])]
          .flatMap(cels)
          .concat(view.bursts.flat(2)))
          assert.ok(!cel || (gun.at[cel[0]] && cel.every(Number.isInteger)), where + ' tile ' + cel?.[0]);
        sound(where, view, alpha);
      }
    }
  });

  test('the gun in the hand shows at every exposure, round count and picture of a reload', async () => {
    Object.assign(globalThis, {
      createImageBitmap: () => Promise.resolve(sheet),
      fetch: () => Promise.resolve(Response.json(atlas)),
      OffscreenCanvas: class {
        getContext = () => pen;
      },
    });
    await loadFirearms();
    for (const { foundry, weapon, frames } of models) {
      const gun = atlas[weapon]!;
      const { alpha } = await inked(gun);
      // The staged pack may decode a compressed lighting film in parallel with
      // the bitmap. A single event-loop turn only waits for the mock bitmap.
      const end = performance.now() + 15000;
      while (!selectView(weapon, 0) && performance.now() < end) await new Promise((done) => setTimeout(done, 5));
      assert.equal(active?.weapon, weapon);
      assert.ok(active?.ready, weapon + ' has a prepared ready sheet');
      refined.clear();
      for (const [tile, box] of active.ready.boxes) refined.set(box.join(), gun.at[tile]!);
      const tiles = new Map(gun.at.map((box, tile) => [box.join(), tile]));
      for (const view of gun.views) {
        const sight = sightFor(weapon, view, view === gun.views[0]);
        if (sight?.kind !== 'iron') continue;
        for (const cel of [view.aim, ...view.shot[1]])
          if (cel) {
            const [u, t, w, h] = gun.at[cel[0]]!;
            const cut = Math.max(0, sight.mount - cel[2]);
            tiles.set([u, t + cut, w, h - cut].join(), cel[0]);
            if (w < 3 || h < 3) continue;
            const owned = active.ready.boxes.get(cel[0]);
            assert.ok(owned, weapon + ' aimed body is on the fine sheet');
            const [bx, by] = owned;
            const part = (dx: number, dy: number, cw: number, ch: number) => {
              assert.ok(dx >= 0 && dy >= 0 && dx + cw <= w && dy + ch <= h);
              refined.set([bx + dx * 2, by + dy * 2, cw * 2, ch * 2].join(), [u + dx, t + dy, cw, ch]);
            };
            if (h > cut) part(0, cut, w, h - cut);
            if (cut && weapon === 'Barrage') {
              part(0, 0, 85 - cel[1], cut);
              part(107 - cel[1], 0, w - 107 + cel[1], cut);
            }
          }
      }
      const known = new Map<string, boolean>();
      /** Whether a tile laid at a place has a pixel on the screen. */
      const shows = (box: number[]) => {
        const key = box.join();
        if (known.has(key)) return known.get(key)!;
        const [, , w, h, x, y] = box as [number, number, number, number, number, number];
        const id = tiles.get(box.slice(0, 4).join())!;
        const cel: Tile = [id, x, y - (box[1]! - gun.at[id]![1])];
        let ink = false;
        for (let j = Math.max(0, y); !ink && j < Math.min(HIGH, y + h); j++)
          for (let i = Math.max(0, x); !ink && i < Math.min(WIDE, x + w); i++) ink = alpha(cel, i, j) > 0;
        known.set(key, ink);
        return ink;
      };
      for (const [sight, view] of gun.views.entries()) {
        const kits = frames.map((variant): ArmoryState => {
          const stats = weaponStats(variant);
          const { reload, mag } = stats;
          const load = { rounds: mag, loadedRounds: mag, reserve: mag, commit: reload, heat: 0, pressure: 0 };
          return { foundry, weapon, variant, sight, ...stats, ...load, interval: 1, shot: -1 };
        });
        drawn(`${weapon} view ${sight}`, gun, view, kits, shows);
      }
    }
  });
} else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
