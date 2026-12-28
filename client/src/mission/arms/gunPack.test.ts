// The gun pack the mission plays, as it is pinned: its table whole, its tiles on its sheets, its every picture drawn.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import sharp from 'sharp';
import { FOUNDRY_MODELS, weaponStats, type ArmoryState, type Foundry } from '../../../../shared/armory.ts';
import { ART } from '../../platform/art.ts';
import { artSight } from '../../platform/armory.ts';
import { loadFirearms, selectView, type Firearm, type GunAtlas, type Tile } from './firearmAtlas.ts';
import { drawFirearm } from './firearms.ts';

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
const pen = {
  canvas: {},
  drawImage: (from: unknown, ...box: number[]) => void (from === sheet && laid.push(box)),
  // No mark shows in the glass of a sight, which is so drawn as it was baked.
  getImageData: (_x: number, _y: number, width: number, height: number) => {
    return { data: new Uint8ClampedArray(width * height * 4), width, height };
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
  const own = new Set(
    [...cels(view), ...(view.optic ? cels(view.optic) : [])].map((cel) => cel && gun.at[cel[0]]!.join()),
  );
  const draw = (
    armory: ArmoryState,
    state: { action: string; aim?: number; age?: number; steady?: boolean },
    arm = 0,
  ) => {
    laid.length = 0;
    drawFirearm(pen, { gun: armory.foundry, armory, aim: 0, time: 0, ...state }, arm % 7, 'Idle', 0);
    const shown = laid.filter((box) => own.has(box.slice(0, 4).join()));
    const { shot, rounds } = armory;
    assert.ok(shown.some(shows), where + ' shows no gun: ' + JSON.stringify({ ...state, shot, rounds }));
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
        for (const cel of [view.shot[aim][tick], view.optic?.shot[aim][tick]])
          assert.ok(!cel || got.includes(gun.at[cel[0]]!.join()), `${where} aim ${aim} never shows exposure ${tick}`);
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
        whole(where, view, frames, foundry === 'Jovian');
        // A stock handgun's mark, which it projects as it is aimed, is a layer of its own as a glass sight is.
        const marked = sight > 0 || weapon === 'Longwatch' || frames[0] === 8;
        assert.equal(!!view.optic, marked, where + ' sight layer');
        assert.equal(!!view.glass, view.zoom === 2.25, where + ' scope glass');
      }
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
      selectView(weapon, 0);
      await new Promise((done) => setImmediate(done));
      const tiles = new Map(gun.at.map((box, tile) => [box.join(), tile]));
      const known = new Map<string, boolean>();
      /** Whether a tile laid at a place has a pixel on the screen. */
      const shows = (box: number[]) => {
        const key = box.join();
        if (known.has(key)) return known.get(key)!;
        const [, , w, h, x, y] = box as [number, number, number, number, number, number];
        const cel: Tile = [tiles.get(box.slice(0, 4).join())!, x, y];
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
