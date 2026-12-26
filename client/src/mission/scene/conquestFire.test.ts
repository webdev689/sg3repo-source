import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { StrikeWork, OrbitalRound } from '../../rules/ordnance.ts';
import type { VehicleState } from '../../rules/vehicles.ts';
import { BOMB, OPENS, PIECE } from '../ordnance/clock.ts';
import type { FieldG, Point } from '../render/g.ts';
import { wisp } from '../field/paint.ts';
import { barrelWake, battleView, hullWake } from './conquestEffects.ts';
import { armyFire } from './conquestFire.ts';
import { fireMission } from './strikeCue.ts';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';

// The real dither sheets are generated the first time dust is seen, with only this part of a canvas.
globalThis.OffscreenCanvas = class {
  readonly getContext = (kind: string) => {
    assert.equal(kind, '2d');
    return {
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData() {},
      fillRect() {},
    };
  };
} as unknown as typeof OffscreenCanvas;

const level = () => 0;

function instrument(layer = true) {
  const rods: Parameters<FieldG['rod']>[] = [],
    glows: Parameters<FieldG['glow']>[] = [],
    smoke: Parameters<FieldG['sprite']>[] = [],
    chips: Parameters<FieldG['tri']>[] = [];
  const pen: Partial<FieldG> = {
    cam: { x: 0, y: 1.8, z: 0, yaw: 0, pitch: 0 },
    ...(layer ? { strikes: {} as NonNullable<FieldG['strikes']> } : {}),
    rod: (...v) => void rods.push(v),
    glow: (...v) => void glows.push(v),
    sprite: (...v) => void smoke.push(v),
    tri: (...v) => void chips.push(v),
  };
  const g = pen as FieldG;
  return { g, see: battleView(g), calls: { rods, glows, smoke, chips } };
}

const commander: StrikeWork = {
  x: 1,
  y: 0,
  z: -45,
  slot: PIECE.artillery,
  age: 1,
  yaw: 0,
  seed: 88524,
};
const order: StrikeWork = { ...commander, army: 'theirs', observer: 85 };
function mission(work: StrikeWork, steady = false) {
  const { g, see, calls } = instrument();
  armyFire(g, [work], g.cam, steady, see, level);
  return calls;
}
const empty = { rods: [], glows: [], smoke: [], chips: [] };

test('observer warnings use the live danger radius, with distinct profiles in steady view', () => {
  const cue = fireMission(order)!;
  const enemy = mission(order, true),
    ally = mission({ ...order, army: 'ours' }, true);
  const [start, tip] = enemy.rods[0]!;
  assert.ok(Math.abs(Math.hypot(start[0] - cue.x, start[2] - cue.z) - cue.radius) < 1e-6);
  assert.ok(tip[1] > start[1]);
  assert.equal(ally.rods[0]![0][1], ally.rods[0]![1][1]);
  assert.notEqual(ally.rods[0]![3], enemy.rods[0]![3]);
  assert.equal(enemy.smoke.length, 0);
});

test('only observer actions draw, and out-of-view and expired impacts emit no geometry', () => {
  assert.deepEqual(mission(commander), empty);
  assert.deepEqual(mission({ ...order, age: -1 }), empty);
  assert.deepEqual(mission({ ...order, z: 300, age: BOMB.hits + 0.17 }), empty);
  assert.deepEqual(mission({ ...order, age: BOMB.hits + 3 }), empty);
});

test('the observer flyover follows the banked aircraft and the elevated release even without the strike layer', () => {
  const work: StrikeWork = {
    ...order,
    age: BOMB.hits - BOMB.falls,
    bomber: {
      at: [5, 39, -92],
      right: [-0.8, 0.6, 0],
      up: [0.6, 0.8, 0],
      nose: [0, 0, -1],
      release: [4.1, 37.8, -92],
    },
  };
  const show = (layer: boolean) => {
    const { g, see, calls } = instrument(layer);
    g.quad = () => {};
    armyFire(g, [work], g.cam, false, see, level);
    return calls;
  };
  const effects = show(true);
  const fallback = show(false);
  assert.deepEqual(effects.glows.slice(-3), fallback.glows.slice(-3));
  assert.deepEqual(effects.smoke, fallback.smoke);
  assert.ok(effects.glows.some(([, y, z]) => y > 40 && z === -85.5));
  assert.ok(effects.glows.some(([, y, z]) => y > 37 && y < 40 && z < -90));
  assert.equal(effects.chips.length, 0);
  assert.ok(fallback.chips.length > 0);
});

test('a strike can skip the whole approach and still draw the same bounded impact', () => {
  const hit = { ...order, age: BOMB.hits + 0.24 };
  const a = mission(hit);
  mission({ ...order, age: BOMB.hits - 0.1 });
  assert.deepEqual(mission(hit), a);
  assert.ok(a.rods.length > 0 && a.rods.length <= 13);
  assert.ok(a.smoke.some(([sheet]) => sheet === wisp(5)));
  assert.ok(a.smoke.length <= 32);
  const quiet = mission(hit, true);
  assert.equal(quiet.smoke.length + quiet.rods.length, 0);
  assert.equal(quiet.glows.length, 1);
});

test('a three-round salvo moves the warning on while the previous impact remains at its actual foot', () => {
  const start = OPENS[PIECE.barrage]!;
  const rounds: OrbitalRound[] = [0, 1, 2].map((gun) => ({
    x: 1 + gun * 4,
    z: -42,
    salvo: 0,
    gun,
    at: start + gun,
    foot: [1 + gun * 4, 2, -42],
  }));
  const work: StrikeWork = {
    ...order,
    slot: PIECE.barrage,
    salvos: 1,
    age: start + 0.19,
    rounds: rounds.slice(1),
    landed: [rounds[0]!],
  };
  const a = mission(work, true);
  const mark = fireMission(work)!;
  assert.equal(mark.x, rounds[1]!.x);
  assert.ok(Math.abs(a.rods[0]![1][0] - mark.x - mark.radius) < 1e-6);
  assert.ok(a.glows.some(([x, y, z]) => x === 1 && y > 2 && z === -42));
  assert.equal(mission({ ...work, age: start + 2.25, rounds: [], landed: rounds }, true).rods.length, 0);
});

const driver = {
  x: 0,
  y: 0,
  z: -35,
  yaw: 0,
  id: 4,
  frame: 'panther',
  speed: 12,
  skid: 0,
  slip: 0,
  roam: { contact: 1, side: 1, shows: 0.21 },
  turret: { fired: 8, yaw: 0, pitch: 0 },
  struck: null,
  wrecked: null,
} as VehicleState;
const nozzle: Point = [0.1, 2.4, -36.6];
test('barrel gas is tied to the mounted gun and stops on a wreck or stale discharge', () => {
  const { g, see, calls } = instrument();
  for (const t of [7.9, 8.4]) barrelWake(g, driver, nozzle, t, false, see);
  barrelWake(g, { ...driver, wrecked: 8 }, nozzle, 8.03, false, see);
  assert.equal(calls.glows.length + calls.smoke.length, 0);
  barrelWake(g, driver, nozzle, 8.03, false, see);
  assert.deepEqual(calls.glows[0]!.slice(0, 3), nozzle);
  assert.equal(calls.smoke.length, 2);
});

test('gravel trails the axle in either gear and stops when the wheels leave the ground', () => {
  for (const speed of [12, -12]) {
    const { g, see, calls } = instrument();
    hullWake(g, { ...driver, speed }, 0, see, level);
    assert.ok(calls.smoke.length > 0 && calls.smoke.length <= 8);
    assert.ok(calls.smoke.every(([, , , z]) => (z - driver.z) * speed > 0));
  }
  const { g, see, calls } = instrument();
  hullWake(g, { ...driver, roam: { ...driver.roam!, contact: 0 } }, 1, see, level);
  hullWake(g, { ...driver, speed: 0 }, 1, see, level);
  assert.deepEqual(calls, empty);
});

test('the world footprint follows the later shell that puts the player at risk', () => {
  const { g, see, calls } = instrument();
  const rounds = [
    { x: 8, z: -45, gun: 0, at: 9.84, salvo: 0 },
    { x: 1, z: -45, gun: 1, at: 10.84, salvo: 0, foot: [-3, 3, -45] as const },
  ];
  const work = { ...order, slot: PIECE.barrage, age: 9, rounds };
  const player = { x: -12, z: -45 };
  armyFire(g, [work], player, true, see, level);
  const cue = fireMission(work, player)!;
  assert.equal(calls.rods[0]![1][0], cue.x + cue.radius);
  assert.notEqual(cue.x, fireMission(work)!.x);
});
test('a direct blast keeps the view clear at the centre of its dust front', () => {
  const atEye = {
    ...order,
    slot: PIECE.railcannon,
    age: 3,
    landed: [{ x: 0, z: 0, gun: 0, at: 2.7, salvo: 0, foot: [0, 0, 0] as const }],
  };
  const hit = mission(atEye);
  assert.equal(hit.glows.length + hit.rods.length, 0);
  assert.ok(hit.smoke.length > 0);
  assert.ok(hit.smoke.every(([, x, , z]) => Math.hypot(x, z) > 3));
});

test('the live Conquest pass sends the observer footprint to the field pen in steady mode', async () => {
  // No deck, weapon or room assets are loaded by this field-only fixture.
  const hooks = registerHooks({
    resolve: (specifier, context, next) =>
      specifier === './elsewhere.ts'
        ? {
            url: 'data:text/javascript,export const Arms={},Crew={},Keel={},Raum={},Wreck={},Hostiles={}',
            shortCircuit: true,
          }
        : next(specifier, context),
  });
  const { drawConquest } = await import('./conquestWorld.ts').finally(() => hooks.deregister());
  const { g, calls } = instrument();
  const conquest = {
    posts: [],
    friends: [],
    armour: { crews: [], falls: [], shells: [] },
    finds: [],
    exit: { phase: 'locked' },
  };
  const run = { p: g.cam, t: 1, host: [], craters: [], works: [order], conquest };
  setFrame({ g, prefs: { steady: true }, screen: REF_SCREEN, run } as unknown as Frame);
  drawConquest();
  assert.deepEqual(calls, mission(order, true));
});

test('a field Mastiff renders one articulated body and a ballistic shot without a duplicate roof tracer', async () => {
  const { drawArmour, mapped } = await import('./conquestArmour.ts');
  const { calledNames, drawCalled } = await import('./calledVehicles.ts');
  const { falling } = await import('../vehicles/rounds.ts');
  for (const side of ['theirs', 'ours']) {
    const { g, calls, see } = instrument();
    const crew = { id: 41, side, duty: 'warn', charge: 0.75, pad: null };
    const car = {
      ...falling({ frame: 'mastiff', side: 'Dorset' }, [1, 0, -25], 0, 0),
      running: true,
      id: crew.id,
      hostile: side === 'theirs',
      roam: { arms: 'machine', contact: 1, sides: [0, 0, 0, 0], dirt: 0 },
    };
    const round = { arms: 'machine', born: 0.91, at: [0, 3, -35], speed: [0, 0, -300] };
    const conquest = { armour: { crews: [crew], shells: [], falls: [] } };
    const run = {
      p: g.cam,
      t: 1,
      step: 'operation',
      craters: [],
      vehicles: [car],
      conquest,
      rounds: [round],
    };
    let parts = 0;
    let marks = 0;
    g.model = () => {
      parts++;
    };
    g.contact = () => {};
    setFrame({ g, run, field: { height: level }, prefs: { steady: true }, screen: REF_SCREEN } as unknown as Frame);
    drawArmour(() => marks++, see);
    assert.equal(marks, side === 'ours' ? 1 : 0);
    assert.equal(parts, 0);
    drawCalled();
    calledNames();
    assert.equal(mapped(conquest as unknown as Parameters<typeof mapped>[0], 60).length, 1);
    assert.ok(parts > 12, 'the hull, legs and gun all came from the live rig');
    assert.equal(calls.rods.length, 2);
    assert.deepEqual(calls.rods[0]![1], round.at);
    assert.equal(
      calls.glows.some((glow) => glow[4] === '#ff3928'),
      side === 'theirs',
    );
  }
});

test('a distant observer pass stays visible, traces banked tips and forgets old paths after a cut', () => {
  const { g, see, calls } = instrument(false);
  g.quad = () => {};
  const fly = (age: number, x: number, z: number, bank = false) => {
    calls.smoke.length = 0;
    const bomber: NonNullable<StrikeWork['bomber']> = {
      at: [x, 80, z],
      nose: [0, 0, -1],
      right: bank ? [0.8, 0.6, 0] : [1, 0, 0],
      up: bank ? [-0.6, 0.8, 0] : [0, 1, 0],
    };
    armyFire(g, [{ ...order, age, bomber }], g.cam, false, see, level);
    return calls.smoke.map((s) => s.slice(1, 4));
  };
  const t = BOMB.hits - BOMB.falls - 0.5;
  assert.deepEqual(fly(t, 0, -420, true), []);
  assert.ok(calls.chips.length > 0);
  const wake = fly(t + 0.05, 0, -424);
  assert.equal(wake.length, 2);
  assert.ok(wake.some(([, y]) => Number(y) > 84));
  assert.deepEqual(fly(t + 0.05, 0, -424), wake);
  assert.deepEqual(fly(t, 0, -420, true), []);
  assert.deepEqual(fly(t + 0.05, 0, -100), []);
  assert.deepEqual(fly(t + 0.4, 0, -124), []);
});
