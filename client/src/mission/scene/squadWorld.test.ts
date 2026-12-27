// Where the squad is drawn on a mission's ground, and which side of each of them the player sees.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { Squadmate } from '../../rules/squad.ts';
import { dot, mouth, Paper, stances, standIn } from '../crew/figuresForTests.ts';
import type { FieldG, Point } from '../render/g.ts';
import type { Run } from '../run.ts';
import { type Field, type Frame, setFrame, setOutsideView } from './frame.ts';
import { REF_SCREEN } from './screen.ts';

// Nobody has a blade at their belt.
const bare = 'data:text/javascript,export const beltHilt=()=>undefined,bladeSoldier=beltHilt';
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === '../arms/blade.ts'
      ? { url: bare, shortCircuit: true }
      : (standIn(specifier, context.parentURL) ?? next(specifier, context)),
});
globalThis.OffscreenCanvas = Paper as unknown as typeof OffscreenCanvas;

const { scale } = await import('../crew/fieldPose.ts');
const { loadRescueCarry } = await import('../crew/rescueCarry.ts');
const { relief } = await import('./level.ts');
const { drawSquad } = await import('./squadWorld.ts');
await loadRescueCarry();

const street = 20,
  storey = 23.6,
  bridge = 24;
/** A house's upper floor, ten metres each way over the street. */
const slab = { x: 0, y: storey - 0.12, z: 0, w: 20, h: 0.24, d: 20, yaw: 0, ceiling: true, building: 'house' };
const house: Partial<Field> = { height: () => street, solids: [slab] };
/** A road's bridge over all of it, with room under it to stand. */
const bridged: Partial<Field> = { height: (_x, _z, from = Infinity) => (bridge <= from ? bridge : street), solids: [] };
/** So wide that whoever lies at the middle of it lies level. */
const pit = { x: 2, z: 0, radius: 40, depth: 0.35 };

type Motion = Partial<NonNullable<Squadmate['p']['motion']>>;
const body = (x: number, z: number, height: number, yaw = 0, motion: Motion = {}) => ({
  ...{ x, z, yaw, pitch: 0, vx: 0, vz: 0, bob: 0, hp: 60, most: 100 },
  motion: { kind: 'ground', height, tick: 0, velocity: 0, ...motion },
});
const mate = (slot: number, p: object, more: object = {}) => ({
  ...{ slot, p, fall: null, gun: 'Crimson', armory: {}, action: 'idle', act: 9, aim: 0, sprint: false, trace: null },
  ...more,
});
const member = { name: 'A B', call: 'AB', seed: 7, faction: 'Crimson' };

/** What is drawn of a squad: each picture, how high its feet are, the line it meets the ground at (`beds`), and how
 *  high the dark under it lies. */
function drawn(
  mates: object[],
  { t = 40, steady = true, craters = [] as object[], outside = false, me = {}, on = house } = {},
) {
  const seen = {
    pictures: [] as unknown[],
    feet: [] as number[],
    beds: [] as number[],
    shades: [] as number[],
    flashes: [] as Point[],
  };
  const known = {
    cam: { x: 0, y: storey + 1.6, z: 6, yaw: 0, pitch: 0 },
    project: () => ({ depth: 6 }),
    // The soles are painted seven texels over a standing picture's last row, and a lying one rests on its own.
    sprite: (...[picture, , y, , , , bed]: Parameters<FieldG['sprite']>) => {
      seen.pictures.push(picture);
      seen.feet.push(y + 7 * scale);
      seen.beds.push(typeof bed === 'object' ? bed.y : bed!);
    },
    tile: (_picture: unknown, ...corners: Point[]) => seen.feet.push(corners[3]![1]),
    contact: (...[x, y, z, , , , , rise]: Parameters<FieldG['contact']>) => seen.shades.push(rise ? rise(x, z) + y : y),
    glow: (...at: Point) => seen.flashes.push(at),
    ...me,
  };
  const g = new Proxy(known, { get: (own, name) => own[name as keyof typeof own] ?? (() => undefined) });
  const squad = { me: 0, fall: null, charges: 1, mates };
  const own = { p: body(0, 5, storey), members: [member, member, member, member], squad };
  const run = { ...own, step: 'operation', t, craters, ramps: [], host: [], fx: [] } as unknown as Run;
  const field = { stands: () => true, ...on };
  setFrame({ g, run, field, prefs: { steady }, screen: REF_SCREEN } as unknown as Frame);
  setOutsideView(outside);
  drawSquad();
  return seen;
}
/** One of the squad drawn with their feet at `height` and the dark under them there too, or at `shade`. */
function stand({ feet, beds, shades }: ReturnType<typeof drawn>, height: number, what: string, shade = height) {
  assert.equal(feet.length, 1, what);
  // No pit lowers the line.
  for (const bed of beds) assert.ok(bed > height - 0.05 && bed < height + 0.5, `${what}: on ground at ${bed}`);
  for (const [at, wanted, name] of [
    [feet[0]!, height, 'feet'],
    [shades[0]!, shade, 'shadow'],
  ] as const)
    assert.ok(Math.abs(at - wanted) < 0.05, `${what}: their ${name} at ${at.toFixed(2)}, not ${wanted.toFixed(2)}`);
}

test('whoever is down, getting up, carried or on their feet is drawn on the floor they are on', () => {
  const down = { by: null, state: 'down', age: 3, lift: 0 };
  for (const [name, height, on] of [
    ['on the street', street, house],
    ['on the floor over it', storey, house],
    ['on a bridge', bridge, bridged],
    ['under a bridge', street, bridged],
  ] as const) {
    const at = (more: Motion = {}) => body(2, 0, height, 0, more);
    stand(drawn([mate(1, at())], { on }), height, `standing ${name}`);
    stand(drawn([mate(1, at(), { fall: down })], { on }), height, `lying ${name}`);
    for (const [state, age] of [
      ['lift', 1.2],
      ['carry', 1.2],
      ['lower', 0.3],
    ] as const)
      stand(
        drawn([mate(1, at(), { fall: { by: 2, state, age } }), mate(2, at())], { on }),
        height,
        `${state}, ${name}, by one of the squad`,
      );
    const mine = [mate(1, body(0, 5, height), { fall: { by: 0, state: 'carry', age: 3 } })];
    stand(drawn(mine, { outside: true, on }), height, `carried ${name} by the player, seen from outside`);
    // The wake-up starts from the ground once they are no longer down.
    drawn([mate(3, at(), { fall: down })], { t: 50, steady: false, on });
    drawn([mate(3, at())], { t: 50.1, steady: false, on });
    stand(drawn([mate(3, at())], { t: 50.4, steady: false, on }), height, `getting up ${name}`);
    // The dark under a jump stays on the floor they left.
    stand(drawn([mate(1, at({ kind: 'jump', height: height + 0.9 }))], { on }), height + 0.9, `a jump ${name}`, height);
  }
});

test('a crater lowers whoever is on the soil, and nobody on a floor over it', () => {
  const craters = [pit];
  const down = { fall: { by: null, state: 'down', age: 3 } };
  drawn([], { craters });
  const dug = relief(2, 0);
  assert.ok(dug < street - 0.3);
  // The rules give a squadmate nobody plays their soles in the pit, and a commander's soldier the ground it was dug in.
  for (const [height, floor, on, name] of [
    [dug, dug, house, 'in it'],
    [street, dug, house, 'in it'],
    [street, dug, bridged, 'in it under a bridge'],
    [storey, storey, house, 'on a floor over it'],
    [bridge, bridge, bridged, 'on a bridge over it'],
  ] as const) {
    stand(drawn([mate(1, body(2, 0, height), down)], { craters, on }), floor, `lying ${name}`);
    stand(drawn([mate(1, body(2, 0, height))], { craters, on }), floor, `standing ${name}`);
  }
});

test('each shows the side the eye sees, wherever in the view they are, and fires from that picture', () => {
  const cam = { x: 3, y: storey + 1.6, z: 9, yaw: 0.7, pitch: 0 };
  for (const { x, z, yaw, side, what } of stances(cam)) {
    const p = body(x, z, storey, yaw);
    const trace = { kind: 'Crimson', born: 39.95, x: 0, y: storey, z: 0 };
    const { pictures, flashes } = drawn([mate(1, p, { action: 'fire', act: 0.05, trace })], { me: { cam } });
    assert.equal(dot(pictures[0]).at, side, what);
    // The flash is at the gun's mouth in that picture, in the plane it stands in.
    const [right, away] = [flashes[0]![0] - x, flashes[0]![2] - z];
    const [c, s] = [Math.cos(cam.yaw), Math.sin(cam.yaw)];
    assert.ok(Math.abs(right * s - away * c) < 1e-9, what);
    assert.equal(Math.round((right * c + away * s) / scale + 47.5) - mouth[0], side, `the flash, ${what}`);
    const fall = { by: 2, state: 'carry', age: 3 };
    const [both] = drawn([mate(1, p, { fall }), mate(2, p)], { me: { cam } }).pictures;
    assert.equal(dot(both).at, side, `with another in their arms, ${what}`);
  }
});
