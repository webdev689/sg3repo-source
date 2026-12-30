// What a frame of a mission draws anew, which is what a full horde and a long fight cost.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { FieldPart } from '../operations/fieldDamage.ts';
import { provinces } from '../operations/provinces.ts';
import type { Region } from '../operations/regions.ts';
import type { FieldG } from '../render/g.ts';
import type { Run } from '../run.ts';
import { type Field, type Frame, setFrame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';
import { PIXELS } from '../render/repaintedForTests.ts';

const posed: number[] = [];
(globalThis as unknown as { posed: number[] }).posed = posed;
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === './elsewhere.ts'
      ? {
          url: `data:text/javascript,export const Arms={},Crew={},Keel={},Raum={},Wreck={};export const Hostiles={
            foot:{},aspect:{husk:1},shadow(){},frame(k,act,t,id){posed.push(id);return {width:1,height:1}}}`,
          shortCircuit: true,
        }
      : next(specifier, context),
});
globalThis.OffscreenCanvas = class {
  readonly getContext = () =>
    new Proxy(PIXELS, { get: (own, key): unknown => Reflect.get(own, key) ?? (() => undefined), set: () => true });
} as unknown as typeof OffscreenCanvas;

const { FieldWear } = await import('../operations/fieldDamage.ts');
const { drawConquest } = await import('./conquestWorld.ts');
const { drawDestruction } = await import('./destruction.ts');
const { drawHold } = await import('./holdWorld.ts');
const { drawSortie } = await import('./sortieWorld.ts');
const { paintWorld } = await import('./world.ts');

/** A pen that keeps what it caches, as the renderer does: how many solid shapes it was handed since last asked, and
 *  under how many names beginning with `start` it keeps any. */
function pen() {
  const kept = new Map<string, { revision: string; many: number }>();
  let shapes = 0;
  const solid = () => void shapes++;
  const known = {
    ...{ cam: { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0 }, project: () => ({ depth: 1 }) },
    ...{ box: solid, rod: solid, tri: solid, quad: solid },
    cache: (key: string, draw: () => void, revision = '') => {
      if (kept.get(key)?.revision === revision) return;
      const before = shapes;
      draw();
      kept.set(key, { revision, many: shapes - before });
    },
  };
  const g = new Proxy(known, {
    get: (own, name) =>
      name in own ? own[name as keyof typeof own] : name === 'viewport' ? undefined : () => undefined,
  }) as unknown as FieldG;
  const keeps = (start: string) => [...kept].filter(([key, { many }]) => many && key.startsWith(start)).length;
  return { g, drawn: () => [shapes, (shapes = 0)][0]!, keeps };
}

const ground = {
  height: () => 0,
  draw: (_cam: unknown, _t: number, _steady: boolean, also: () => void) => also(),
} as unknown as Field;
function frame(g: FieldG, run: object) {
  const still = {
    t: 5,
    step: 'field',
    p: { x: 0, z: 0, motion: {} },
    host: [],
    brood: [],
    fx: [],
    marks: [],
    craters: [],
    ramps: [],
    ...run,
  };
  setFrame({ run: still as unknown as Run, field: ground, prefs: {}, profile: {}, g, screen: REF_SCREEN } as Frame);
}

test('of a horde, only the bodies in view are posed', () => {
  const { g } = pen();
  const husk = (id: number, x: number, z: number) => ({
    ...{ id, kind: 'husk', x, z, hp: 10, hurt: 0, age: 1, t: 1, appearance: 1, status: 'idle', wounds: [], drops: [] },
  });
  frame(g, { host: [husk(1, 0, -12), husk(2, 0, 30), husk(3, -40, -5), husk(4, 2, 1)] });
  paintWorld(g.cam);
  assert.deepEqual(posed, [1, 4], 'the one ahead, and the one at the shoulder whose arm may show');
});

test('a soldier or his body is painted only where he, or his shadow, can be in view', () => {
  const { g } = pen();
  const body = (x: number, z: number) => ({ id: 1, kind: 'soldier', x, z, hp: 0, age: 1, t: 1, appearance: 1 });
  const look = (x: number, z: number) => () => (frame(g, { host: [body(x, z)] }), paintWorld(g.cam));
  // With no falls loaded, painting one says so.
  assert.throws(look(0, -20), /still loading/);
  assert.throws(look(0, 8), /still loading/, 'his shadow falls ahead');
  for (const [x, z] of [
    [0, 12],
    [-60, -10],
    [60, -10],
  ] as const)
    assert.doesNotThrow(look(x, z), `${x}, ${z}`);
});

test('the yard’s panels are built once, and a hit builds only those beside it again', () => {
  const { g, drawn } = pen();
  const panel = (x: number, z: number, hp = 4) => ({ x, z, side: false, high: 1.5, hp, scar: 1, dx: 0, dz: 0, at: 0 });
  const cover = [panel(0, -95), panel(9, -94), panel(0, -120), panel(4, -200)];
  const look = (panels: object[]) => {
    frame(g, { step: 'siege', cover: panels });
    Object.assign(g.cam, { z: -101 });
    drawDestruction(true, 5);
    return drawn();
  };
  const all = look(cover);
  assert.ok(all > 60);
  assert.equal(look(cover), 0);
  const hit = look([panel(0, -95, 3), ...cover.slice(1)]);
  assert.ok(hit > 0 && hit > all / 2 && hit < all, 'the two that stand side by side');
  Object.assign(g.cam, { z: 0 });
});

test('what stands still on a mission is built once, and again only when it changes', () => {
  const { g, drawn } = pen();
  const exit = { x: 90, z: 0, radius: 4, phase: 'ready', clock: 0, span: 8 };
  const gate = { x: 40, z: 0, outX: 1, outZ: 0, inner: true, bars: 'shut', hp: 420, full: 420, struck: null };
  const hold = { phase: 'held', t: 5, core: { x: 0, z: 0, hp: 900, full: 1000, struck: null }, gates: [gate], exit };
  const look = (diff: object, t = 5) => (
    frame(g, { t, hold: { ...hold, t, finds: [], ...diff } }),
    drawHold(),
    drawn()
  );
  assert.ok(look({}) > 100);
  assert.equal(look({}, 6), 0);
  assert.ok(look({ gates: [{ ...gate, bars: 'broken', hp: 0 }] }, 7) > 0, 'a gate that breaks shows it');

  const camp = { x: 20, z: 0, size: 'nest', radius: 9, cleared: 3, nests: [{ x: 20, z: 0, left: 0 }] };
  const breach = { left: -2, span: 8, mouths: [{ x: 9, z: 9 }] };
  const sortie = {
    t: 5,
    jobs: [],
    camps: [camp],
    caches: [{ x: 5, z: 5, opened: null }],
    finds: [],
    breach,
    call: null,
    exit,
  };
  const roam = (diff: object, t = 5) => (frame(g, { t, sortie: { ...sortie, t, ...diff } }), drawSortie(), drawn());
  assert.ok(roam({}) > 100);
  assert.equal(roam({}, 6), 0);
  assert.ok(roam({ caches: [{ x: 5, z: 5, opened: 6 }] }, 7) > 0, 'a case that is opened shows it');

  // A breach that has not opened builds only the layers that took a step, and what it leaves lies there from then on.
  const mouths = [{ x: -30, z: 9 }];
  const breaking = (left: number, t: number) => roam({ camps: [], breach: { left, span: 8, mouths } }, t);
  const half = breaking(4, 8);
  assert.ok(half > 100, 'the soil is up before anything is');
  assert.equal(breaking(4, 8.1), 0);
  const step = breaking(3.9, 8.2);
  assert.ok(step > 0 && step < half / 2, `${step} of ${half}`);
  assert.ok(breaking(-1, 13) > 100, 'it is torn open');
  assert.equal(breaking(-2, 14), 0);
  assert.ok(roam({ camps: [], breach: null }, 30) > 100, 'it dies back');
  assert.equal(roam({ camps: [], breach: null }, 31), 0);

  // A cell and the cradle it goes to, which shows it once it is in.
  const cell = {
    task: 'carry',
    state: 'waiting',
    x: -9,
    z: 0,
    to: { x: 30, z: 20 },
    cell: { x: -9, z: 0 },
    held: false,
  };
  const carry = (diff: object, t: number) => roam({ camps: [], breach: null, jobs: [{ ...cell, ...diff }] }, t);
  assert.ok(carry({}, 32) > 40);
  assert.equal(carry({}, 33), 0);
  assert.ok(carry({ state: 'done' }, 34) > 40, 'it is in');
  assert.equal(carry({ state: 'done' }, 35), 0);

  const post = { x: 10, z: 0, radius: 12, holder: 'ours', hold: 0 };
  const armour = { crews: [], shells: [], falls: [] };
  const fight = (diff: object, t = 5) => (
    frame(g, {
      t,
      conquest: { t, posts: [{ ...post, ...diff }], friends: [], armour, finds: [], exit: { phase: 'locked' } },
    }),
    drawConquest(),
    drawn()
  );
  assert.ok(fight({}) > 70);
  assert.equal(fight({}, 6), 1, 'its mast alone, which is drawn as thick as it is far');
  assert.ok(fight({ holder: 'theirs' }, 7) > 50, 'a post that is taken shows it');
});

test('of a camp’s nests, only the skins in view are built anew in a frame', () => {
  const { g, drawn } = pen();
  const beats = (...at: [x: number, z: number][]) => {
    const nests = at.map(([x, z]) => ({ x, z, left: 1 }));
    const camp = { x: 0, z: 0, size: 'nest', radius: 9, cleared: null, nests };
    const sortie = { t: 5, jobs: [], camps: [camp], caches: [], finds: [], breach: null, exit: { phase: 'locked' } };
    frame(g, { sortie });
    drawSortie();
    // What stands still of it is built by now.
    drawn();
    drawSortie();
    return drawn();
  };
  const one = beats([0, -20]);
  assert.ok(one > 60);
  assert.equal(beats([0, -20], [0, 20], [-40, -5], [60, 9]), one, 'and none behind the eye or beside its view');
  assert.equal(beats([15.5, -10]), one, 'one beside the view, whose glow shows in it');
});

test('of a long fight’s breaches, only the scars the ground still shows are kept', () => {
  const { g, keeps } = pen();
  const rest = { jobs: [], camps: [], caches: [], finds: [], call: null, exit: { phase: 'locked' } };
  const roam = (t: number, breach: object | null) => (frame(g, { t, sortie: { ...rest, t, breach } }), drawSortie());
  const closed = (n: number) => {
    roam(20 * n, { left: -1, span: 8, mouths: [{ x: n * 9, z: 30 }] });
    roam(20 * n + 15, null);
    return keeps('mouth/');
  };
  roam(0, null);
  const one = closed(1);
  assert.ok(one > 0);
  assert.equal(Math.max(...Array.from({ length: 19 }, (_, n) => closed(n + 2))), 12 * one);
});

test('rubble is drawn moving until it lies still, then built once, and never where it cannot be seen', () => {
  const { g, drawn } = pen();
  // The atlas mark settles on impact. Count it separately from the moving solids.
  let tiles = 0;
  g.tile = () => void tiles++;
  const part = { id: 'wall', kind: 'wall', x: 0, y: 1, z: -10, w: 2, h: 2, d: 0.5, yaw: 0, paint: '#888888' };
  const region = { province: provinces[0], height: () => 0, radius: 512, roadDistance: () => Infinity };
  const wear = new FieldWear(region as unknown as Region, [part as unknown as FieldPart]);
  wear.take({ parts: [{ id: 0, hp: 0, scar: 1, dx: 1, dz: 0 }], craters: [], contact: null } as never, 0);
  const at = (time: number, seen: 'both' | 'light' = 'both') => (wear.draw(g, 'r', time, false, () => seen), drawn());
  assert.ok(at(1) > 0 && at(1.1) > 0);
  const stamped = tiles;
  assert.ok(stamped > 0);
  assert.equal(at(7, 'light'), 0);
  assert.ok(at(7.1) > 0);
  assert.equal(at(8), 0);
  assert.equal(tiles, stamped);
  const pits: object[] = [];
  const dig = (pit: object) => {
    pits.push(pit);
    wear.take({ parts: [], craters: [...pits], contact: null } as never, 9);
    return at(9);
  };
  assert.equal(dig({ x: 100, z: -10, radius: 2, depth: 0.3 }), 0, 'a crater out of its reach leaves it as it lies');
  assert.ok(dig({ x: 0, z: -10, radius: 2, depth: 0.3 }) > 0, 'a crater under it moves it');
  assert.equal(at(9), 0);
  pits.pop();
  assert.ok(dig({ x: 0, z: -10, radius: 2, depth: 0.6 }) > 0, 'and so does the same one, deeper');
  assert.equal(dig({ x: 70, z: -10, tx: 40, tz: -10, radius: 2, depth: 0.3 }), 0);
  assert.ok(dig({ x: 70, z: -10, tx: 20, tz: -10, radius: 2, depth: 0.3 }) > 0, 'and a furrow that ends by it');
});
