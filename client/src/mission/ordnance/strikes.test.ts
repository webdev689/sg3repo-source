import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { MissionInput } from '../../rules/input.ts';
import { missionFrom, type MissionEvent } from '../../rules/mission.ts';
import type { StrikeWork } from '../../rules/ordnance.ts';
import { holdGround, holdRegion } from '../operations/holdGround.ts';
import { groundFor, survey } from '../operations/missionAt.ts';
import type { MissionGround } from '../operations/missionGround.ts';
import { firsts } from '../operations/provinces.ts';
import type { G } from '../render/g.ts';
import { MOST, SCAR_FINE, SCAR_SIDE, STRIKE_AT, STRIKE_FLOATS, touched, TOUCHED } from '../render/strikeGround.ts';
import { Cards, type StrikeLayer } from '../render/strikeLayer.ts';
import { SEE } from '../keel/aloft.ts';
import { SKY } from '../render/strikeShader.ts';
import type { Run } from '../run.ts';
import { BOMB, OPENS, PIECE } from './clock.ts';
import { aircraft, bomb, placed } from './jet.ts';
import { Brush, hypot, sub, type V } from './kit.ts';
import { Moments } from './moments.ts';
import { Scars } from './scars.ts';
import { vesselOver } from './sky.ts';
import { type Scene, Strikes, trackOrdnance } from './strikes.ts';

const MODULE = new WebAssembly.Module(
  readFileSync(new URL('../../../../generated/wasm/mission.wasm', import.meta.url)),
);
const BROUGHT = ['artillery', 'beam', 'railcannon', 'strafe'];
const ORDNANCE = Object.fromEntries(BROUGHT.map((id) => [id, 1]));
const INTRO = { seed: 1, vessel: 'Rook', livery: 0, commander: true, rack: 0, ordnance: ORDNANCE, brought: BROUGHT };
const ARMORY = { foundry: 'Dorset', variant: 0, sight: 0 };
const FILE = {
  ...{ version: 3, alias: 'Kestrel', save: 'orbit', cleared: true, starter: 'Dorset' },
  armory: ARMORY,
  intro: INTRO,
};

/** The layer the strikes fill, without a graphics card behind it, seen from `eye` to the north. */
function bare(eye: V) {
  const cards = (floats: number) => new Cards(floats, 9000);
  return {
    view: { eye, right: [1, 0, 0], up: [0, 1, 0], ahead: [0, 0, -1], pixel: 0.002 },
    ...{ shards: cards(16), dust: cards(16), flames: cards(11), sky: cards(17) },
    jet: Object.assign(cards(11), { behind: 0 }),
    uniform: new Float32Array(STRIKE_FLOATS),
    scars: new Float32Array(SCAR_SIDE * SCAR_SIDE * 2),
    scarred: () => undefined,
    vessel: () => undefined,
    air: new Float32Array(24),
    shown: false,
  } as unknown as StrikeLayer;
}

/** Four pieces brought to the field, played by the real rules, and their strikes drawn every sixth tick. */
function brought({ land, orders, region }: MissionGround = holdGround(holdRegion(firsts[0]!, 96), 0)) {
  const mission = missionFrom(MODULE);
  mission.make(FILE, { assist: false, story: false, steady: true }, 1847);
  mission.deploy(land, orders);
  const eye: [number, number, number] = [0, 2, 0];
  const layer = bare(eye);
  const strikes = new Strikes(layer);
  const lights: V[] = [];
  const glow = (x: number, y: number, z: number) => lights.push([x, y, z]);
  const g = new Proxy({}, { get: (_, key) => (key === 'glow' ? glow : () => ({ x: 0, y: 0, depth: 1, k: 1 })) }) as G;
  /** A frame six ticks on, seen from `off` metres beside the player. */
  const frame = (input: MissionInput = {}, off = 0) => {
    for (let i = 0; i < 6; i++) {
      mission.tick(i ? {} : input);
      trackOrdnance(mission.events(), { works: [] });
    }
    const run = mission.state() as unknown as Run;
    [eye[0], eye[2]] = [run.p.x + off, run.p.z];
    for (const batch of [layer.shards, layer.dust, layer.flames, layer.sky, layer.jet]) batch.count = 0;
    lights.length = 0;
    strikes.draw({
      ...{
        g,
        run,
        field: { solids: [] },
        comfort: { steady: true, shake: 0 },
        soil: region.height,
        beacon: () => undefined,
      },
      body: () => ({ y: 0, tall: 1, high: 1, wide: 1 }),
    } as unknown as Scene);
    return layer.uniform[STRIKE_AT.touched]!;
  };
  return { frame, layer, lights, run: () => mission.state()! };
}

/** A run with nothing in it but `works`, and `host` with its feet at `feet`, drawn at `t` seconds: what of it goes up
 *  into the sky, and the layer. */
function still(host: object[] = [], feet = 0) {
  const layer = bare([0, 2, 0]);
  const strikes = new Strikes(layer);
  const g = new Proxy({}, { get: () => () => ({ x: 0, y: 0, depth: 1, k: 1 }) }) as G;
  const p = { x: 0, y: 1.7, z: 0, yaw: 0 };
  const draw = (t: number, works: StrikeWork[] = []) => {
    for (const batch of [layer.dust, layer.sky]) batch.count = 0;
    const run = {
      ...{ t, p, works, host, vehicles: [], ammo: {}, launched: [], grenades: [] },
      company: { seat: 0 },
    };
    strikes.draw({
      ...{ g, run, field: { solids: [] }, comfort: { steady: true, shake: 0 }, soil: () => 0, beacon: () => undefined },
      body: () => ({ y: feet, tall: 1, high: 1, wide: 1 }),
    } as unknown as Scene);
    return Array.from({ length: layer.sky.count }, (_, i) => layer.sky.data.slice(i * 17, i * 17 + 17));
  };
  return { layer, strikes, draw };
}
const FOOT = [20, 0, -30] as const;
/** A call from orbit with its first round at `at`, by an army's observer or, with no `army`, by the player. */
const call = (slot: number, army: StrikeWork['army'], age: number, fired: boolean): StrikeWork => ({
  ...{ slot, ...(army && { army }), age, x: 20, y: 0, z: -30, yaw: 0, seed: 5 },
  rounds: [{ x: 20, z: -30, gun: 1, salvo: 0, at: OPENS[slot]!, ...(fired && { foot: FOOT }) }],
});

test('a round about to land has its red ring, unless it is an allied observer’s, which cannot hurt the squad', () => {
  const { layer, draw } = still();
  let t = 1;
  const rings = (slot: number, army: StrikeWork['army'], fired: boolean) => {
    draw((t += 0.1), [call(slot, army, OPENS[slot]! - 0.5, fired)]);
    return layer.uniform.subarray(STRIKE_AT.lands, STRIKE_AT.rims).filter((part, i) => i % 4 === 3 && part > 0).length;
  };
  for (const [slot, fired] of [
    [PIECE.barrage, true],
    [PIECE.railcannon, false],
  ] as const) {
    assert.equal(rings(slot, undefined, fired), 1);
    assert.equal(rings(slot, 'theirs', fired), 1);
    assert.equal(rings(slot, 'ours', fired), 0, `piece ${slot}`);
  }
});

test('an enemy observer’s fire comes from the other side of the sky, and leaves the player’s vessel dark', () => {
  const ship = vesselOver([0, 2, 0]).at;
  /** How far toward the player's vessel, over the ground, a way up from the target leads. */
  const toward = (up: ArrayLike<number>) => Math.sign((up[0]! - FOOT[0]) * ship[0] + (up[2]! - FOOT[2]) * ship[2]);
  for (const [slot, what, hit] of [
    [PIECE.railcannon, 'slug', 'slugHit'],
    [PIECE.barrage, 'shell', 'shellHit'],
  ] as const)
    for (const [army, side] of [
      ['theirs', -1],
      ['ours', 1],
      [undefined, 1],
    ] as const) {
      const said = `piece ${slot} of ${army}`;
      // The rules send the way up to the guns that fire.
      const way = { dx: side * SEE[0], dy: SEE[1], dz: side * SEE[2] };
      const { layer, draw } = still();
      const { uniform, dust } = layer;
      const happens = (kind: string, born: number) => {
        const event = { kind: 'ordnance', what: kind, born, x: FOOT[0], y: 0, z: FOOT[2], ...way };
        trackOrdnance([{ ...event, size: 1, on: 'soil' } as MissionEvent], { works: [] });
      };
      const rail = slot === PIECE.railcannon;
      const waits = draw(10, [call(slot, army, OPENS[slot]! - 0.6, false)]);
      assert.equal(uniform[STRIKE_AT.misc + 1]! > 0, rail && side > 0, `${said}: its port charges`);
      assert.deepEqual(
        waits.map((line) => toward(line.subarray(3, 6))),
        rail ? [side] : [],
        `${said}: it is aimed`,
      );
      // The shaft on the mark is the first of the cards: the way from its foot to its top.
      assert.equal(toward([0, 1, 2].map((i) => FOOT[i]! - dust.data[3 + i]!)), side, `${said}: the shaft leans`);

      happens(what, 10.02);
      const falls = draw(10.03, [call(slot, army, OPENS[slot]! - 0.03, true)]);
      assert.equal(falls.length, 2, `${said}: a flash in the sky and the round itself`);
      for (const line of falls) assert.equal(toward(line.subarray(line[13] === SKY.muzzle ? 0 : 3)), side, said);
      const flashes = [0, 1, 2].filter((deck) => uniform[STRIKE_AT.decks + deck * 4 + 2]! > 0);
      assert.deepEqual(flashes, !rail && side > 0 ? [1] : [], `${said}: its deck flashes`);

      happens(hit, 10.1);
      const { rounds, ...work } = call(slot, army, OPENS[slot]! + 0.04, true);
      const after = draw(10.12, [{ ...work, rounds: [], landed: rounds! }]);
      assert.equal(after.length > 0, rail);
      for (const line of after) if (line[13] === SKY.tracer) assert.equal(toward(line.subarray(3)), side, said);
      if (rail) assert.equal(Math.sign(uniform[STRIKE_AT.beamUp]!), side, `${said}: the light it leaves`);
    }
});

test('the last of a burnt body goes as ash from the floor it lay on', () => {
  const storey = 3.6;
  const { strikes, draw } = still([{ id: 1, kind: 'husk', x: 0, z: 0, hp: 0, downAt: 0, ordeal: { char: 1 } }], storey);
  const from: number[] = [];
  strikes.moments.flames.ash = (_x, y) => void from.push(y);
  draw(10);
  assert.deepEqual(from, [storey]);
});

test('a bomb’s scorch behind the eye costs the ground nothing, and it is there again as the eye turns to it', () => {
  const { layer, strikes, draw } = still();
  const shown = (...at: V) => {
    strikes.moments.scorch = [{ at, born: 1 }];
    draw(300);
    return layer.uniform[STRIKE_AT.touched];
  };
  draw(299.95);
  assert.equal(layer.uniform[STRIKE_AT.touched], TOUCHED.not);
  assert.equal(shown(0, 0, -200), TOUCHED.lit);
  assert.equal(shown(0, 0, 200), TOUCHED.not);
  // Its burn reaches 13.5 m along the ground, so the last of it can still be underfoot.
  assert.equal(shown(0, 0, 13), TOUCHED.lit);
  Object.assign(layer.view, { ahead: [0, 0, 1] });
  assert.equal(shown(0, 0, 200), TOUCHED.lit);
});

test('the ground is spared while pieces are only brought, warned from the call on, and burnt where a strike was', () => {
  const { frame, layer, run } = brought();
  assert.ok(frame() === TOUCHED.not && run().brought?.length === 4 && !run().works?.length);
  assert.ok(layer.uniform[STRIKE_AT.scars + 2]! > 0, 'the ground its scars are kept for is known all the while');
  frame({ acts: [{ call: 'beam' }] });
  frame({ acts: ['ordnance'] });
  const seen = Array.from({ length: 300 }, () => frame());
  const first = seen.find((how) => how !== TOUCHED.not);
  assert.equal(first, TOUCHED.warned, 'the beacon in the air is marked');
  assert.equal(run().works?.length ?? 0, 0, 'the strike is over');
  assert.equal(seen.at(-1), TOUCHED.lit, 'and its burns lie');
  assert.ok(layer.scars.some((much) => much > 0));
  assert.equal(frame({}, 400), TOUCHED.not, 'a player who goes far enough off leaves them behind');
  assert.equal(frame(), TOUCHED.lit, 'and finds them on coming back');
});

test('a burn is told of for as long as the ground shows any of it', () => {
  const layer = { scars: new Float32Array(SCAR_SIDE * SCAR_SIDE * 2) } as StrikeLayer;
  const scars = new Scars(layer);
  // The last of its ground to be shown, at the reach, with the burn's middle more and more past it.
  const edge = Array.from({ length: 80 }, (_, i) => ((i - 40) & (SCAR_SIDE - 1)) * SCAR_SIDE + Scars.reach * SCAR_FINE);
  const told = Array.from({ length: 25 }, (_, i) => {
    scars.reset();
    scars.char(Scars.reach + i / 4, 0, 2, 0.95, 0, 0, 0);
    return { shown: edge.some((at) => layer.scars[at * 2]), burnt: scars.burnt };
  });
  for (const [i, { shown, burnt }] of told.entries()) assert.ok(burnt || !shown, `${i / 4} m past the edge`);
  assert.ok(told[8]!.shown && !told[24]!.burnt, '2 m and 6 m past it');
});

test('each thing a strike lays on the ground is said to, one by one', () => {
  const rest = () => {
    const uniform = new Float32Array(STRIKE_FLOATS);
    uniform.fill(-1, STRIKE_AT.scorch, STRIKE_AT.decks);
    uniform[STRIKE_AT.misc + 3] = 1;
    return uniform;
  };
  assert.equal(touched(rest(), false), TOUCHED.not);
  assert.equal(touched(rest(), true), TOUCHED.lit, 'a burn kept');
  const says = (at: number, value: number) => {
    const uniform = rest();
    uniform[at] = value;
    return touched(uniform, false);
  };
  for (let i = 0; i < MOST.fires; i++) assert.equal(says(STRIKE_AT.fires + i * 4 + 3, 0.4), TOUCHED.lit);
  for (let i = 0; i < MOST.blasts; i++) assert.equal(says(STRIKE_AT.blasts + i * 4 + 3, 0.4), TOUCHED.lit);
  for (let i = 0; i < MOST.scorch; i++) assert.equal(says(STRIKE_AT.scorch + i * 4 + 3, 0), TOUCHED.lit);
  assert.equal(says(STRIKE_AT.beam + 3, 0.72), TOUCHED.lit);
  assert.equal(says(STRIKE_AT.shock + 3, 0.1), TOUCHED.lit);
  assert.equal(says(STRIKE_AT.craft + 3, 1), TOUCHED.lit);
  assert.equal(says(STRIKE_AT.misc + 3, 0.8), TOUCHED.lit, 'the day dimmed');
  for (let i = 0; i < MOST.lands; i++) assert.equal(says(STRIKE_AT.lands + i * 4 + 3, 0.01), TOUCHED.warned);
  for (let i = 0; i < MOST.marks; i++) assert.equal(says(STRIKE_AT.marks + i * 4 + 3, 1), TOUCHED.warned);
  // What the vessel, the hot air and the bodies read is none of the ground's.
  for (const at of [STRIKE_AT.decks + 2, STRIKE_AT.hullAt, STRIKE_AT.misc + 1, STRIKE_AT.misc + 2, STRIKE_AT.scars + 2])
    assert.equal(says(at, 1), TOUCHED.not);
});

// The original departures went through the slopes beyond the squad's ground.
for (const [kind, at, turns] of [
  ['open', 'kestrel/tempest-bay', [1, 4]],
  ['conquest', 'tern/chain-ridge', [11, 8]],
] as const)
  test(`both Fletcher strikes clear the mountains of ${at} in ${kind}`, () => {
    const sides = { ours: 'Dorset', theirs: 'Crimson', attacks: true, garrison: null } as const;
    const made = survey({ at, kind, level: 1, day: 20_000, won: 1, cause: { front: 0, sides } });
    const field = groundFor(made, null);
    for (const [i, call] of ['artillery', 'strafe'].entries()) {
      const { frame, run, lights } = brought(field);
      frame({ look: [(turns[i]! * Math.PI) / 6, 0], acts: [{ call }] });
      frame({ acts: ['ordnance'] });
      let seen = 0,
        away = false,
        delivered = false;
      for (let n = 0; n < 104; n++) {
        frame();
        const work = run().works?.find(({ army }) => !army);
        if (!work) {
          if (seen) break;
          continue;
        }
        const jet = call === 'artillery' ? work.bomber : work.jet;
        assert.ok(jet);
        const point = placed(aircraft(jet));
        if (seen === 0) assert.ok(jet.at[1] > work.y + 120 && jet.nose[1] < 0);
        seen++;
        away = jet.at[1] > work.y + 500 && jet.nose[1] > 0;
        const nose = point(0, -0.34, 6.2);
        assert.ok(
          lights.some((at) => hypot(...sub(at, nose)) < 1e-6),
          'the airframe follows the simulated pose',
        );
        for (const [x, y, z] of [nose, jet.at, point(-8.45, -0.12, -3.37), point(8.45, -0.12, -3.37)])
          assert.ok(y > field.region.height(x, z), `${call} at ${work.age} s`);
        if (work.bomber?.release && work.age > BOMB.hits - BOMB.falls) {
          const target: V = [work.x, work.y, work.z];
          const start = bomb(target, work.bomber.release, BOMB.hits - BOMB.falls);
          assert.ok(hypot(...sub(start.at, work.bomber.release)) < 1e-6);
          assert.deepEqual(bomb(target, work.bomber.release, BOMB.hits).at, target);
          delivered = true;
        }
        if (work.fired === 156) delivered = true;
      }
      assert.ok(seen > 50 && away && delivered, call);
      assert.ok(!run().works?.some(({ army }) => !army));
    }
  });

test('only a low pass disturbs the ground, and its dust follows the hillside', () => {
  const soil = (x: number, z: number) => 40 + x / 4 - z / 3;
  const moments = new Moments(new Brush({} as StrikeLayer), soil);
  const dirt: V[] = [],
    kicks: number[] = [];
  moments.debris.soil = (at) => void dirt.push(at);
  moments.kick = (_, power) => void kicks.push(power);
  const bomber = { at: [0, 60, 0], nose: [0, 0, -1], up: [0, 1, 0], right: [1, 0, 0] } as const;
  const work = { slot: PIECE.artillery, x: 0, y: 40, z: 0, seed: 4, age: BOMB.over, yaw: 0, bomber };
  moments.flyby(work, [0, 160, 0], 0);
  moments.comfort.steady = true;
  moments.flyby(work, bomber.at, 0);
  assert.equal(kicks.length + dirt.length, 0);
  moments.comfort.steady = false;
  moments.flyby({ ...work, y: 60 }, bomber.at, 0);
  assert.equal(dirt.length, 0);
  moments.flyby(work, bomber.at, 0);
  assert.ok(kicks.length > 0 && dirt.length > 0);
  for (const [x, y, z] of dirt) assert.equal(y, soil(x, z) + 0.1);
});
