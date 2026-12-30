import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { StrikeWork, OrbitalRound } from '../../rules/ordnance.ts';
import type { VehicleState } from '../../rules/vehicles.ts';
import { BOMB, OPENS, PIECE } from '../ordnance/clock.ts';
import { vesselOver } from '../ordnance/sky.ts';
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

test('a round comes down from the squad’s own vessel only when an ally called it', () => {
  const foot = [0, 0, -60] as const;
  const { at } = vesselOver([0, 1.8, 0]);
  for (const [slot, ink] of [
    [PIECE.barrage, '#ffae55'],
    [PIECE.railcannon, '#94efff'],
  ] as const) {
    const age = OPENS[slot]! - 0.04;
    const rounds = [{ x: 0, z: -60, salvo: 0, gun: 1, at: OPENS[slot]!, foot }];
    for (const [army, side] of [
      ['ours', 1],
      ['theirs', -1],
    ] as const) {
      const trail = mission({ ...order, army, slot, age, rounds }).glows.filter((glow) => glow[4] === ink);
      assert.equal(trail.length, 6);
      const [x, , z] = trail.at(-1)!;
      assert.equal(Math.sign((x - foot[0]) * at[0] + (z - foot[2]) * at[2]), side, `piece ${slot} of ${army}`);
    }
  }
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

test('the smoke of a damaged post is drawn only where it can be seen', async () => {
  const { drawConquest } = await import('./conquestWorld.ts');
  const smoke = (z: number) => {
    const { g, calls } = instrument();
    const post = { name: 'Mine', x: 0, z, radius: 12, holder: null, near: [0, 0], changed: null, hold: 0 };
    const conquest = {
      ours: 'Crimson',
      theirs: 'Dorset',
      ...{ posts: [post], friends: [], finds: [], exit: { phase: 'locked' }, won: null, outcome: null, t: 1 },
      armour: { crews: [], falls: [], shells: [] },
      theater: { roles: [0], damaged: 1, event: 0, groups: [], variant: 1, phase: 1 },
    };
    const run = { p: g.cam, t: 1, host: [], craters: [], works: [], conquest };
    const hulls = new Set<Parameters<FieldG['model']>[0]>();
    g.model = (model) => void hulls.add(model);
    g.quad = g.box = () => {};
    setFrame({ g, prefs: { steady: true }, screen: REF_SCREEN, run } as unknown as Frame);
    drawConquest();
    if (z < 0) assert.equal(hulls.size, 2, 'the two fleets above the post use distinct models');
    return calls.smoke.length;
  };
  assert.ok(smoke(-200) > 0);
  assert.equal(smoke(200), 0);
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

test('the mission garrison uses one live Mastiff rig, one rescue marker and the actual strike footprint', async () => {
  const { drawLine, waiting } = await import('./lineWorld.ts');
  const { drawCalled } = await import('./calledVehicles.ts');
  const { falling } = await import('../vehicles/rounds.ts');
  const { g, calls } = instrument();
  const car = {
    ...falling({ frame: 'mastiff', side: 'Dorset' }, [2, 0, -25], 0, 0),
    running: true,
    id: 501,
    roam: { arms: 'machine', contact: 1, sides: [0, 0, 0, 0], dirt: 0 },
  };
  const front = {
    t: 6,
    ours: 'Dorset',
    phase: 'contact',
    friends: [{ id: 8, x: 1, z: -15, hp: 1, t: 2, appearance: 1 }],
    sites: [{ kind: 'rescue', state: 'open', x: 1, z: -15, actor: 8 }],
    strike: { x: 8, z: -46, radius: 5.5, left: 2.4 },
    crews: [{ id: 501, duty: 'warn', charge: 0.6, pad: null }],
  } as unknown as Parameters<typeof drawLine>[0];
  const run = { p: g.cam, t: 6, host: [], craters: [], vehicles: [car], front, step: 'operation' };
  let parts = 0;
  g.model = () => {
    parts++;
  };
  g.contact = () => {};
  setFrame({ g, run, field: { height: level }, prefs: { steady: true }, screen: REF_SCREEN } as unknown as Frame);
  assert.equal(waiting(front, 8), true);
  drawLine(front);
  assert.equal(parts, 0);
  assert.equal(calls.smoke.length, 2, 'only the downed soldier and the vehicle, no standing chevron at a wound');
  assert.equal(calls.rods[0]![1][0], 13.5);
  drawCalled();
  assert.ok(parts > 12);
  assert.equal(waiting({ ...front, sites: front.sites.map((s) => ({ ...s, kind: 'escort' })) }, 8), false);
});

test('a field shock follows the same slope on both sides of every segment', async () => {
  const { impactFront } = await import('./bulwarkFx.ts');
  const { g, calls } = instrument();
  const height = (x: number, z: number) => 14 + x / 5 - z / 7;
  setFrame({
    g,
    run: { craters: [] },
    field: { height },
    prefs: { steady: true },
    screen: REF_SCREEN,
  } as unknown as Frame);
  impactFront(
    {
      phase: 3,
      radius: 2,
      power: 1,
      start: 0,
      finish: 1,
      born: 0,
      contactX: 0,
      contactZ: 0,
      contactMask: 0,
      clawHits: [
        [0, 0],
        [0, 0],
      ],
      tracks: [
        [
          { x: -1, z: -8 },
          { x: 3, z: -20 },
        ],
      ],
    },
    0.14,
  );
  assert.ok(calls.chips.length > 10);
  for (const [a, b, c] of calls.chips) {
    for (const [x, y, z] of [a, b, c]) assert.ok(y - height(x, z) > 0 && y - height(x, z) < 0.25);
  }
});

test('a disabled vehicle has a visible seven metre perimeter before the first repair tick', async () => {
  const { drawLine } = await import('./lineWorld.ts');
  const render = (hull: number | null, contested = false) => {
    const { g, calls } = instrument();
    const front = {
      t: 5,
      ours: 'Dorset',
      phase: 'contact',
      friends: [],
      crews: [],
      strike: null,
      sites: [{ kind: 'recover', state: 'open', x: 0, z: -10, hull, progress: 0, alarm: false, contested }],
    } as unknown as Parameters<typeof drawLine>[0];
    const run = { p: g.cam, t: 5, host: [], craters: [], vehicles: [], front, step: 'operation' };
    setFrame({ g, run, field: { height: level }, prefs: { steady: true }, screen: REF_SCREEN } as unknown as Frame);
    drawLine(front);
    return calls.rods;
  };
  const rods = render(44);
  assert.ok(rods.length > 0);
  for (const [a] of rods) assert.ok(Math.abs(Math.hypot(a[0], a[2] + 10) - 7) < 1e-6);
  assert.notEqual(rods[0]![3], render(44, true)[0]![3]);
  assert.deepEqual(render(null), []);
});
