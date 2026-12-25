import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { mock, test } from 'node:test';
import { deflateSync } from 'node:zlib';
import type { Sides } from '../../../../shared/war/cause.ts';
import { artAt, type ArtName } from '../../platform/art.ts';
import type { Army } from '../../rules/enemies.ts';
import type { G } from '../render/g.ts';
import type { Host, Run } from '../run.ts';
import { setFrame, type Frame } from '../scene/frame.ts';
import { REF_SCREEN } from '../scene/screen.ts';
import { rankCells } from './aftermathLook.ts';
import { LOOKS, TAKES } from './soldierLooks.ts';

// The other scenes' art has no part in what the armies hold.
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === './elsewhere.ts'
      ? {
          url: 'data:text/javascript,export const Arms={},Crew={},Hostiles={},Keel={},Raum={},Wreck={}',
          shortCircuit: true,
        }
      : next(specifier, context),
});
globalThis.OffscreenCanvas = class {
  readonly getContext = () => ({
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(4 * w * h) }),
    putImageData() {},
  });
} as unknown as typeof OffscreenCanvas;

const { keepArmies, loadArmies } = await import('./armies.ts');
const { drawAftermath } = await import('./aftermath.ts');
const { drawSoldier } = await import('./soldier.ts');

/** A file of cells with nothing painted in them. */
function empty(cells: number, extra: number) {
  const out = new ArrayBuffer(12 + extra + 4 * (cells + 1));
  new Uint32Array(out, 0, 3).set([0x32524f44, cells, extra]);
  return new Uint8Array(deflateSync(new Uint8Array(out)));
}
const stands = LOOKS * 122 * 8;
const joints = 22 * 4 * 8 * 29 + (3984 + 1) * 4;
const files = (army: Army): [ArtName, Uint8Array<ArrayBuffer>][] => {
  const name = army.toLowerCase() as Lowercase<Army>;
  return [
    [`mission/soldiers/${name}`, empty(stands, 2 * stands)],
    [`mission/aftermath/${name}`, empty(7824, joints)],
    [`mission/aftermath/${name}-ranks`, empty(rankCells(TAKES[army]), 0)],
  ];
};
const art = new Map(
  (['Dorset', 'Crimson', 'Jovian', 'Saturnian'] as const)
    .flatMap(files)
    .map(([name, file]) => [artAt(name), { name, file }]),
);

const asked: string[] = [];
let held: Promise<void> = Promise.resolve();
mock.method(globalThis, 'fetch', async (url: string) => {
  const { name, file } = art.get(url)!;
  asked.push(name);
  await held;
  return new Response(file);
});
/** The files asked for since the last look, once nothing is on its way. */
async function fetched(): Promise<string[]> {
  for (let quiet = 0, seen = asked.length; quiet < 5; quiet++) {
    await new Promise((resolve) => setTimeout(resolve, 5));
    if (asked.length !== seen) [quiet, seen] = [0, asked.length];
  }
  return asked.splice(0).sort();
}
const all = (...armies: string[]) =>
  armies
    .flatMap((army) => [`mission/aftermath/${army}`, `mission/aftermath/${army}-ranks`, `mission/soldiers/${army}`])
    .sort();

/** Whose look a soldier of `faction` is drawn in, up and then fallen. */
function look(faction: Army): Army {
  let army: Army | undefined;
  const g = new Proxy({ cam: { x: 0, y: 1.6, z: 8, yaw: 0, pitch: 0 } } as unknown as G, {
    get: (own, name): unknown => Reflect.get(own, name) ?? (() => undefined),
  });
  const rifle = { faction, class: 'light', facing: 0, aim: [0, 1, 0], tracer: [0, 1, 0], fired: null };
  const e = { id: 1, kind: 'soldier', x: 0, z: 0, hp: 3, age: 3, hurt: 0, status: 'idle', rifle } as unknown as Host;
  setFrame({
    run: { t: 5, step: 'siege', ramps: [], craters: [] } as unknown as Run,
    g,
    screen: REF_SCREEN,
  } as unknown as Frame);
  drawSoldier(g, e, e.rifle!, 5, 0, true, undefined, undefined, (_cell, worn) => ((army = worn), [0, 0]));
  drawAftermath(g, { ...e, hp: 0, fall: 'chest' }, 0, 0, true);
  return army!;
}
const between = (ours: Army, theirs: Army) => ({ ours, theirs }) as Sides;

test("a landing lets go of every army but Dorset's and those in the fight, and asking again fetches it again", async () => {
  await loadArmies(['Dorset', 'Crimson', 'Jovian'], true);
  assert.deepEqual(await fetched(), all('crimson', 'dorset', 'jovian'));
  assert.deepEqual([look('Crimson'), look('Jovian'), look('Saturnian')], ['Crimson', 'Jovian', 'Dorset']);
  keepArmies(between('Saturnian', 'Crimson'));
  assert.deepEqual([look('Crimson'), look('Jovian')], ['Crimson', 'Dorset']);
  await loadArmies(['Crimson', 'Jovian'], true);
  assert.deepEqual(await fetched(), all('jovian'));
  assert.equal(look('Jovian'), 'Jovian');
  keepArmies();
  assert.deepEqual([look('Crimson'), look('Jovian'), look('Dorset')], ['Dorset', 'Dorset', 'Dorset']);
});

test('an army let go while it loads leaves nothing behind, and fetches no more of itself', async () => {
  let arrive = () => {};
  held = new Promise((resolve) => (arrive = resolve));
  const loading = loadArmies(['Saturnian'], true);
  keepArmies();
  arrive();
  await loading;
  assert.deepEqual(await fetched(), ['mission/aftermath/saturnian', 'mission/soldiers/saturnian']);
  assert.equal(look('Saturnian'), 'Dorset');
  await loadArmies(['Saturnian'], true);
  assert.deepEqual(await fetched(), all('saturnian'));
  assert.equal(look('Saturnian'), 'Saturnian');
});
