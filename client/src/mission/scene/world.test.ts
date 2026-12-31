// What a frame of a mission shows of whoever is on its ground: the side the player sees, and a Frag's shade under it.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { stances } from '../crew/figuresForTests.ts';
import type { FieldG, Point } from '../render/g.ts';
import { type Field, type Frame, setFrame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';

/** Who was drawn, and which of their eight sides: 0 is the front, and then on to their left. */
const sides: [string, number][] = [];
(globalThis as unknown as { sides: typeof sides }).sides = sides;
const stands: Record<string, string> = {
  './elsewhere.ts': `export const Arms={fragWorld(){}},Crew={},Keel={},Raum={},Wreck={},Hostiles={foot:{},aspect:{},shadow(){},
    frame(kind,act,t,id,dir){sides.push([kind+' '+act,dir]);return {width:1,height:1}}}`,
  '../hostiles/aftermath.ts': `export const drawBleeding=()=>{},followBlood=()=>{},
    drawAftermath=(g,e,y,dir)=>void sides.push([e.fall??'fallen',dir])`,
};
registerHooks({
  resolve: (specifier, context, next) =>
    specifier in stands
      ? { url: `data:text/javascript,${encodeURIComponent(stands[specifier]!)}`, shortCircuit: true }
      : next(specifier, context),
});
globalThis.OffscreenCanvas = class {
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }
  readonly getContext = () =>
    new Proxy(
      {},
      {
        get: (_, name) =>
          name === 'createImageData'
            ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
            : () => undefined,
        set: () => true,
      },
    );
} as unknown as typeof OffscreenCanvas;

const { depthOf } = await import('./fragments.ts');
const { paintWorld } = await import('./world.ts');

const street = 20;
const open: Partial<Field> = { height: () => street, solids: [] };

/** Paints what `run` holds as seen from `cam`: the corners of each picture laid flat. */
function paint(
  run: object,
  { cam = {}, on = open, traces = [] as Point[][], sprites = [] as Parameters<FieldG['sprite']>[] } = {},
) {
  const laid: Point[][] = [];
  const eye = { x: 3, y: street + 1.6, z: 9, yaw: 0.7, pitch: 0, fov: 1.8, ...cam };
  const known = {
    cam: eye,
    sprite: (...args: Parameters<FieldG['sprite']>) => void sprites.push(args),
    quad: (a: Point, b: Point, c: Point, d: Point) => void traces.push([a, b, c, d]),
    tile: (_picture: unknown, ...corners: Point[]) => void laid.push(corners.slice(0, 4)),
  };
  const g = new Proxy(known, {
    get: (own, name) => own[name as keyof typeof own] ?? (name === 'viewport' ? undefined : () => undefined),
  }) as unknown as FieldG;
  const field = { stands: () => true, draw: (...[, , , also]: Parameters<Field['draw']>) => also(), ...on };
  const still = { t: 5, step: 'operation', p: { x: eye.x, z: eye.z, motion: {} }, craters: [], ramps: [] };
  const empty = { host: [], brood: [], fx: [], marks: [] };
  const frame = { g, field, run: { ...still, ...empty, ...run }, prefs: {}, profile: {}, screen: REF_SCREEN };
  setFrame(frame as unknown as Frame);
  sides.length = 0;
  paintWorld(eye);
  return laid;
}

test('the mission draws the live Shrike in place of a ground actor and keeps its bolt when it leaves view', () => {
  const sprites: Parameters<FieldG['sprite']>[] = [];
  const traces: Point[][] = [];
  const cam = { yaw: 0 };
  const shrike = { phase: 'fire', morph: 2, progress: 0.72, yaw: 0, aim: [3, street + 1.3, -2] };
  const e = {
    id: 17,
    t: 2,
    x: 3,
    z: -4,
    hp: 4,
    lift: street + 3,
    appearance: 1,
    hurt: 0,
    status: 'attack',
    kind: 'skitter',
    shrike,
  };
  paint({ host: [e] }, { traces, sprites, cam });
  assert.equal(sides.length, 0);
  assert.equal(sprites.length, 1);
  assert.ok(Math.abs(sprites[0]![2] + sprites[0]![5] / 2 - e.lift - 0.43) < 1e-9);
  assert.equal(traces.length, 3);
  traces.length = 0;
  sprites.length = 0;
  paint({ host: [{ ...e, z: 19 }] }, { traces, sprites, cam });
  assert.equal(sprites.length, 0);
  assert.equal(traces.length, 3);
  // The room reports the undeformed ground at rest. Only the corpse sinks into the excavation.
  const craters = [{ x: e.x, z: e.z, radius: 4, depth: 1 }];
  const down = { ...e, hp: 0, lift: street, shrike: { ...shrike, phase: 'death', progress: 1 } };
  paint({ host: [e, { ...down, id: 18 }], craters }, { sprites, cam });
  assert.equal(sprites.length, 2);
  const center = (index: number) => sprites[index]![2] + sprites[index]![5] / 2;
  assert.ok(Math.abs(center(0) - e.lift - 0.43) < 1e-9);
  assert.ok(Math.abs(center(1) - street + depthOf(craters, e.x, e.z) - 0.43) < 1e-9);
});

test('whoever faces the player shows their front wherever in the view they are, and the rest of them as they turn', () => {
  const cam = { x: 3, z: 9, yaw: 0.7 };
  for (const { x, z, yaw, side, what } of stances(cam)) {
    const body = { x, z, lift: street, age: 1, t: 1, appearance: 1, hurt: 0, wounds: [], drops: [] };
    const climbs = { ...body, id: 1, kind: 'husk', hp: 9, status: 'walk', climb: { at: 0.4, yaw } };
    const rifle = { faction: 'Dorset', facing: yaw };
    const fallen = { ...body, id: 2, kind: 'soldier', hp: 0, status: 'death', rifle };
    const hurt = { ...body, id: 3, kind: 'soldier', hp: 9, status: 'idle', rifle };
    const front = { friends: [hurt], sites: [{ state: 'open', kind: 'rescue', actor: 3, x, z }] };
    paint({ host: [climbs, fallen], front }, { cam });
    const each = ['husk walk', 'fallen', 'clutch'].map((who) => [who, side]);
    assert.deepEqual(sides, each, what);
    // One on level ground comes at the player.
    paint({ host: [{ ...climbs, climb: undefined }] }, { cam });
    assert.deepEqual(sides, [['husk walk', 0]], what);
  }
});

test('a Frag casts its shade on the floor under it: upstairs, under a bridge and down in a pit', () => {
  const storey = street + 3.6,
    bridge = street + 10,
    pit = { x: 0, z: 0, radius: 4, depth: 1.2 };
  const slab = { x: 0, y: storey - 0.12, z: 0, w: 20, h: 0.24, d: 20, yaw: 0, ceiling: true, building: 'house' };
  const bridged = { ...open, height: (_x: number, _z: number, from = Infinity) => (bridge <= from ? bridge : street) };
  const shade = (y: number, on = open, craters: object[] = []) => {
    const frag = { x: 0.5, y, z: 0, out: true, age: 0.5, spin: 0, seed: 1, hits: [] };
    const laid = paint({ frag, craters }, { on });
    assert.equal(laid.length, 1);
    const [a, b] = laid[0]!;
    return { at: a![1], wide: Math.hypot(b![0] - a![0], b![2] - a![2]) };
  };
  const ground = shade(street + 0.5);
  assert.ok(Math.abs(ground.at - street - 0.024) < 1e-9);
  const dug = depthOf([pit], 0.5, 0);
  for (const [name, floor, on, craters] of [
    ['upstairs', storey, { ...open, solids: [slab] }, [pit]],
    ['on a bridge over a pit', bridge, bridged, [pit]],
    ['under a bridge', street, bridged, []],
    ['in a pit', street - dug, open, [pit]],
  ] as [string, number, Partial<Field>, object[]][]) {
    const { at, wide } = shade(floor + 0.5, on, craters);
    assert.ok(Math.abs(at - floor - 0.024) < 1e-9, `${name}: at ${at.toFixed(2)}, not ${(floor + 0.024).toFixed(2)}`);
    assert.ok(Math.abs(wide - ground.wide) < 1e-9, `${name}: ${wide.toFixed(2)} m wide, not ${ground.wide.toFixed(2)}`);
  }
});

test('a live charged slam uses its own cel clock and a fixed ring even when the actor leaves view', () => {
  const traces: Point[][] = [];
  const assault = {
    move: 'slam',
    victim: 0,
    age: 0.61,
    wind: 1.08,
    active: 0.2,
    end: 2.33,
    origin: [0, street, 1],
    target: [0, street, 0],
    path: [0, street, 1],
    lanes: [],
    radius: 1.65,
    hits: 1,
    beat: 0,
  };
  const e = {
    x: 0,
    z: 1,
    lift: street,
    id: 2,
    t: 3,
    appearance: 1,
    hp: 3,
    kind: 'husk',
    status: 'attack',
    age: 0.61,
    hurt: 0,
    assault,
  };
  paint({ host: [e] }, { traces });
  assert.ok(sides.some(([name]) => name === 'husk attack'));
  const ring = traces.filter((points) =>
    points.every(([x, y, z]) => Math.abs(y - street - 0.06) < 0.001 && Math.hypot(x, z) <= 1.651),
  );
  assert.ok(ring.length >= 12);
  const far: Point[][] = [];
  paint({ host: [{ ...e, x: 124, z: 204 }] }, { traces: far });
  assert.equal(sides.length, 0);
  assert.deepEqual(far, traces);
});
