import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MissionEnemy } from '../../rules/enemies.ts';
import type { MissionState } from '../../rules/mission.ts';
import type { Particle } from '../run.ts';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';
import { markDeck, Trauma, dryTime, stain, surfaceFor } from './trauma.ts';

const player = { x: 0, z: 0, yaw: 0 } as MissionState['p'];
const target = {
  id: 1,
  kind: 'husk',
  x: 0,
  z: -4,
  t: 1,
  hp: 3,
  full: 5,
  hurt: 0.16,
  age: 0,
  status: 'walk',
} as MissionEnemy;
const trace = { x: -0.18, y: 1.05, z: -4, kind: 'Crimson' as const, impact: true, organic: true, born: 1, beam: false };
const sample = { t: 1, p: player, host: [target], frag: null, trace };

test('a repeated shot reopens the same site, a new region keeps its own scar and death stops the leak', () => {
  const field = new Trauma();
  field.advance(sample);
  field.advance(sample);
  assert.equal(field.spray.length, 1);
  const first = field.spray[0]!;
  assert.equal(first.side, -1);
  assert.equal(first.width, -0.18);
  field.advance({ ...sample, t: 1.11, p: { ...player, yaw: 1 }, host: [{ ...target, x: 1 }] });
  assert.equal(field.drips.length, 1);
  assert.notEqual(field.drips[0]!.x, first.x);
  assert.equal(first.x, -0.18);
  field.advance({ ...sample, t: 1.3, host: [{ ...target, hp: 2 }], trace: { ...trace, born: 1.3 } });
  const reopened = field.wounds.get(1)!;
  assert.equal(reopened.sites.length, 1);
  assert.equal(reopened.pressure, 1.43);
  field.advance({ ...sample, t: 1.6, host: [{ ...target, hp: 1 }], trace: { ...trace, y: 1.5, born: 1.6 } });
  assert.equal(field.wounds.get(1)!.sites.length, 2);
  const down = { ...target, hp: 0 };
  field.advance({ ...sample, t: 1.9, host: [down], trace: { ...trace, born: 1.9 } });
  assert.equal(field.wounds.get(1)!.latest.tier, 2);
  field.advance({ ...sample, t: 4, host: [{ ...down, age: 2.1 }] });
  assert.equal(field.spray.length, 4);
  assert.equal(field.drips.length, 1);
});

test('a deflected shot does not make a wound and a blast moves contacts away from the epicentre', () => {
  const field = new Trauma();
  field.advance({ ...sample, host: [{ ...target, kind: 'bulwark' }], trace: { ...trace, organic: false } });
  assert.equal(field.spray.length, 0);
  const impact = { slot: 3 as const, age: 0, x: -2, z: -4 };
  field.advance({
    ...sample,
    t: 1.3,
    trace: null,
    host: [{ ...target, hp: 0 }],
    support: { impact } as NonNullable<MissionState['support']>,
  });
  assert.equal(field.spray[0]?.yaw, Math.PI / 2);
  assert.equal(field.spray[0]?.tier, 3);
});

test('a long fight keeps the pools of whoever fell last and of every body still there', () => {
  const field = new Trauma();
  const body = (id: number) => ({ ...target, id, kind: 'soldier', hp: 0, x: 3 * id, age: 5 }) as MissionEnemy;
  for (let id = 2; id <= 700; id++) field.advance({ ...sample, t: id, trace: null, host: [body(1), body(id)] });
  assert.equal(field.pools.size, 256);
  assert.ok(field.pools.has(1) && field.pools.has(700) && !field.pools.has(3));
  const crowd = Array.from({ length: 300 }, (_, i) => body(1000 + i));
  for (const t of [800, 801]) field.advance({ ...sample, t, trace: null, host: crowd });
  assert.deepEqual(
    [...field.pools.keys()],
    crowd.map(({ id }) => id),
  );
});

test('a wet step leaves three progressively lighter prints on the same boot and dry remains transfer nothing', () => {
  for (const age of [-0.25, 2, dryTime + 1]) {
    const field = new Trauma();
    for (let i = 0; i <= 10; i++) {
      field.advance({
        ...sample,
        t: 30 + i * 0.3,
        trace: null,
        host: [{ ...target, hp: 0, z: -1, age: age + i * 0.3 }],
        p: { ...player, z: -i },
      });
    }
    assert.deepEqual(
      field.prints.map((f) => [f.z, f.strength, f.direction]),
      age === 2
        ? [
            [-1, 0, 4],
            [-3, 1, 4],
            [-5, 2, 4],
          ]
        : [],
    );
  }
});

test('floor deposits persist when particles expire and clear at a room reset', () => {
  const source: Particle[] = [],
    next: Particle[] = [],
    reset: Particle[] = [];
  stain([], source, sample, false);
  stain(source, next, { ...sample, t: 1.02 }, false);
  assert.equal(surfaceFor(next)?.spray.length, 1);
  stain(next, reset, { ...sample, t: 1.03, host: [], trace: null }, true);
  assert.equal(surfaceFor(reset)?.spray.length, 0);
  assert.notEqual(surfaceFor(reset), surfaceFor(next));
});

test('a raised landing supports wet boots and keeps wound height relative to the floor', () => {
  const ramps = [{ x0: -1, x1: 1, z0: -6, z1: 2, y0: 1.35, y1: 1.35 }];
  const field = new Trauma();
  const motion = { kind: 'ground', height: 1.35 } as NonNullable<MissionState['p']['motion']>;
  field.advance({
    ...sample,
    ramps,
    p: { ...player, motion },
    trace: { ...trace, y: 2.4 },
    host: [{ ...target, lift: 1.35 }],
  });
  assert.ok(Math.abs(field.spray[0]!.height - 1.05) < 0.0001);
  assert.equal(field.spray[0]!.lift, 0);
  field.advance({
    ...sample,
    ramps,
    t: 4,
    trace: null,
    p: { ...player, motion, z: -1 },
    host: [{ ...target, lift: 1.35, hp: 0, age: 2, z: -1 }],
  });
  assert.equal(field.prints[0]?.strength, 0);
});

test('a rifleman keeps the full head impact height and the room owns all drips', () => {
  const field = new Trauma();
  const host = [{ ...target, kind: 'soldier' as const }];
  field.advance({ ...sample, host, trace: { ...trace, y: 1.75 + 0.018 } });
  field.advance({ ...sample, host, trace: null, t: 1.3 });
  assert.equal(field.spray.length, 1);
  assert.equal(field.spray[0]?.height, 1.75);
  assert.equal(field.drips.length, 0);
});

test('field boots pick up fresh seep and grounded bodies, including interrupted reactions', () => {
  const mark = { x: 0, z: -101, type: 'seep' as const, radius: 0.32, level: 1, seed: 4, born: 29 };
  const body = { ...target, kind: 'soldier' as const, hp: 0, z: -101, fall: 'chest' as const };
  function step(host: MissionEnemy[], marks: MissionState['marks'] = []) {
    const field = new Trauma();
    for (const z of [-100, -101])
      field.advance({ ...sample, host, marks, trace: null, t: -71 - z, p: { ...player, z } });
    return field.prints.length;
  }
  assert.equal(step([], [mark]), 1);
  assert.equal(step([], [{ ...mark, born: 30 - dryTime }]), 0);
  assert.equal(step([], [{ ...mark, type: 'scorch' }]), 0);
  assert.equal(step([{ ...body, age: 0.6 }]), 0);
  assert.equal(step([{ ...body, age: 0.9 }]), 1);
  assert.equal(step([{ ...body, age: 0.6, finishAt: 0.1 }]), 1);
});

test('a rifle hit has the same local height on the raised cap and down in a crater', () => {
  for (const [z, floor] of [
    [-101, 0.121],
    [-112, -0.36],
  ] as const) {
    const field = new Trauma();
    const host = [{ ...target, z, kind: 'soldier' as const }];
    const craters = [{ x: 0, z: -112, radius: 1.3, depth: 0.36 }];
    field.advance({ ...sample, host, craters, trace: { ...trace, z, y: 1.46 + 0.018 + floor } });
    assert.ok(Math.abs(field.spray[0]!.height - 1.46) < 1e-6);
    assert.equal(field.spray[0]!.baked, false);
  }
});

test('a single Dorset landing leaves a fixed pool after retirement and dries without sliding or replay', () => {
  const field = new Trauma();
  const actor = { ...target, kind: 'soldier' as const, hp: 0, fall: 'chest' as const, downYaw: 0.7 };
  field.advance({ ...sample, host: [actor] });
  assert.ok(field.spray[0]!.baked);
  assert.equal(field.pools.size, 0);
  field.advance({ ...sample, t: 2, host: [{ ...actor, age: 1 }], trace: null });
  const pool = field.pools.get(actor.id)!;
  assert.equal(pool.born, 1.7);
  assert.equal(pool.yaw, 0.7);
  field.advance({ ...sample, t: 10, host: [], p: { ...player, z: -4, yaw: 2 }, trace: null });
  assert.equal(field.prints.length, 1);
  assert.equal(field.pools.get(actor.id), pool);
  field.advance({ ...sample, t: 33, host: [], p: { ...player, z: -3 }, trace: null });
  field.advance({ ...sample, t: 34, host: [], p: { ...player, z: -4 }, trace: null });
  assert.equal(field.prints.at(-1)?.strength, 1);
});

test('the finishing sword owns the wound even if a previous round hit the same actor', () => {
  const field = new Trauma();
  const cut = { ...target, bladeCut: 'right' as const, downYaw: 1.9, hp: 0, age: 0.05 };
  field.advance({ ...sample, t: 1.1, host: [cut] });
  const hit = field.spray[0]!;
  assert.equal(hit.yaw, 1.9);
  assert.equal(hit.side, 1);
  assert.equal(hit.born, 1.05);
  assert.equal(hit.tier, 3);
  field.advance({ ...sample, t: 1.5, p: { ...player, yaw: -1.6 }, host: [{ ...cut, age: 0.45 }] });
  assert.equal(field.spray.length, 1);
  assert.equal(hit.yaw, 1.9);
});

test("a soldier's wound is where the round met him, on high ground and up on a crate there", () => {
  setFrame({ run: { craters: [] }, screen: REF_SCREEN, field: { height: () => 20 } } as unknown as Frame);
  for (const lift of [20, 21.8]) {
    const field = new Trauma();
    field.advance({
      ...sample,
      host: [{ ...target, kind: 'soldier', lift }],
      trace: { ...trace, y: lift + 1.4 },
    });
    assert.ok(Math.abs(field.spray[0]!.height - 1.382) < 1e-9, `${field.spray[0]!.height} at ${lift}`);
  }
  setFrame({ run: { craters: [] }, screen: REF_SCREEN } as unknown as Frame);
});

test('a wound and its drips stay with the floor of each impact, while nests own their rupture', () => {
  const floor = { x: 0, z: -4, w: 6, d: 7, y: 8.88, h: 0.24, yaw: 0, ceiling: true };
  setFrame({
    field: { solids: [floor], stands: () => true, height: () => 5.5 },
    screen: REF_SCREEN,
    run: {},
  } as unknown as Frame);
  const surface = new Trauma();
  const body = { ...target, lift: 9 };
  surface.advance({ ...sample, host: [body, { ...body, id: 2, kind: 'nest' }], trace: { ...trace, y: 10.05 } });
  assert.equal(surface.spray.length, 1);
  assert.equal(surface.spray[0]?.deck, 9);
  assert.equal(surface.spray[0]?.lift, 0);
  surface.advance({ ...sample, t: 1.25, host: [body], trace: null });
  assert.equal(surface.drips[0]?.deck, 9);
  surface.advance({ ...sample, t: 1.55, host: [{ ...body, lift: 5.5 }], trace: null });
  assert.equal(surface.drips.at(-1)?.deck, undefined);
  assert.equal(surface.spray[0]?.deck, 9);
});

test('the room stain keeps the nest floor after the dead actor leaves the roster', () => {
  const floor = { x: 0, z: -4, w: 6, d: 7, y: 8.88, h: 0.24, yaw: 0, ceiling: true };
  setFrame({
    field: { solids: [floor], stands: () => true, height: () => 5.5 },
    screen: REF_SCREEN,
    run: {},
  } as unknown as Frame);
  const mark = { x: 0, z: -4, type: 'ichor' as const, born: 1, level: 3.5, radius: 2.2, seed: 4 };
  assert.equal(markDeck(mark), 9);
  assert.equal(markDeck({ ...mark, level: 0 }), undefined);
});

test('Shrike injuries remain in the air until the room reports a landing on the deck', () => {
  setFrame({ run: { craters: [] }, screen: REF_SCREEN, field: { height: () => 2 } } as unknown as Frame);
  const surface = new Trauma();
  const air = {
    ...target,
    kind: 'skitter' as const,
    lift: 5,
    shrike: { phase: 'cruise', progress: 0 },
  } as MissionEnemy;
  surface.advance({ ...sample, trace: { ...trace, y: 5.43 }, host: [air] });
  assert.equal(surface.spray[0]?.airborne, true);
  assert.equal(surface.spray[0]?.lift, 3);
  const dead = { ...air, hp: 0, age: 1, lift: 2.3, shrike: { phase: 'death', progress: 0.99 } } as MissionEnemy;
  surface.advance({ ...sample, t: 2, host: [dead] });
  assert.equal(surface.pools.size, 0);
  surface.advance({ ...sample, t: 2.1, host: [{ ...dead, lift: 2, shrike: { ...dead.shrike!, progress: 1 } }] });
  assert.equal(surface.pools.get(air.id)?.born, 2.1);
  surface.advance({ ...sample, t: 2.5, host: [{ ...dead, lift: 2, shrike: { ...dead.shrike!, progress: 1 } }] });
  assert.equal(surface.pools.get(air.id)?.born, 2.1);
  setFrame({ run: {}, screen: REF_SCREEN } as unknown as Frame);
});

test('a Shrike under a bridge keeps its spray and landing pool under the deck', () => {
  const height = (_x: number, _z: number, below = Infinity) => (below >= 8 ? 8 : 2);
  setFrame({ run: { craters: [] }, screen: REF_SCREEN, field: { height } } as unknown as Frame);
  const surface = new Trauma();
  const air = { ...target, kind: 'skitter', lift: 4, shrike: { phase: 'cruise', progress: 0 } } as MissionEnemy;
  surface.advance({ ...sample, trace: { ...trace, y: 4.43 }, host: [air] });
  assert.equal(surface.spray[0]?.beneath, 4);
  const dead = { ...air, hp: 0, lift: 2, shrike: { phase: 'death', progress: 1 } } as MissionEnemy;
  surface.advance({ ...sample, t: 2, host: [dead] });
  assert.equal(surface.pools.get(dead.id)?.beneath, 2);
  setFrame({ run: {}, screen: REF_SCREEN } as unknown as Frame);
});
