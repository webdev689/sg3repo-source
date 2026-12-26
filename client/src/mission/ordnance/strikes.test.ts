import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { MissionInput } from '../../rules/input.ts';
import { missionFrom } from '../../rules/mission.ts';
import { holdGround, holdRegion } from '../operations/holdGround.ts';
import { firsts } from '../operations/provinces.ts';
import type { G } from '../render/g.ts';
import { MOST, SCAR_FINE, SCAR_SIDE, STRIKE_AT, STRIKE_FLOATS, touched, TOUCHED } from '../render/strikeGround.ts';
import { Cards, type StrikeLayer } from '../render/strikeLayer.ts';
import type { Run } from '../run.ts';
import { Scars } from './scars.ts';
import { type Scene, Strikes, trackOrdnance } from './strikes.ts';

const MODULE = new WebAssembly.Module(
  readFileSync(new URL('../../../../generated/wasm/mission.wasm', import.meta.url)),
);
const BROUGHT = ['barrage', 'beam', 'railcannon', 'strafe'];
const ORDNANCE = Object.fromEntries(BROUGHT.map((id) => [id, 1]));
const INTRO = { seed: 1, vessel: 'Rook', livery: 0, commander: true, rack: 0, ordnance: ORDNANCE, brought: BROUGHT };
const ARMORY = { foundry: 'Dorset', variant: 0, sight: 0 };
const FILE = {
  ...{ version: 3, alias: 'Kestrel', save: 'orbit', cleared: true, starter: 'Dorset' },
  armory: ARMORY,
  intro: INTRO,
};

/** Four pieces brought to a held machine, played by the real rules, and their strikes drawn every sixth tick. */
function brought() {
  const { land, orders } = holdGround(holdRegion(firsts[0]!, 96), 0);
  const mission = missionFrom(MODULE);
  mission.make(FILE, { assist: false, story: false, steady: true }, 1847);
  mission.deploy(land, orders);
  const cards = (floats: number) => new Cards(floats, 9000);
  const eye: [number, number, number] = [0, 2, 0];
  const layer = {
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
  const strikes = new Strikes(layer);
  const g = new Proxy({}, { get: () => () => ({ x: 0, y: 0, depth: 1, k: 1 }) }) as G;
  /** A frame six ticks on, seen from `off` metres beside the player. */
  const frame = (input: MissionInput = {}, off = 0) => {
    for (let i = 0; i < 6; i++) {
      mission.tick(i ? {} : input);
      trackOrdnance(mission.events(), { works: [] });
    }
    const run = mission.state() as unknown as Run;
    [eye[0], eye[2]] = [run.p.x + off, run.p.z];
    for (const batch of [layer.shards, layer.dust, layer.flames, layer.sky, layer.jet]) batch.count = 0;
    strikes.draw({
      ...{ g, run, field: { solids: [] }, comfort: { steady: true, shake: 0 }, soil: () => 0, beacon: () => undefined },
      body: () => ({ y: 0, tall: 1, high: 1, wide: 1 }),
    } as unknown as Scene);
    return layer.uniform[STRIKE_AT.touched]!;
  };
  return { frame, layer, run: () => mission.state()! };
}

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
