import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { mock, test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { artAt, type ArtName } from '../../platform/art.ts';
import { rankCells } from './aftermathLook.ts';
import { LOOKS, TAKES } from './soldierLooks.ts';

// The other scenes' art has no part in what an army asks for.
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
  readonly getContext = () => ({ createImageData: () => ({ data: new Uint8ClampedArray(4) }) });
} as unknown as typeof OffscreenCanvas;
const { followBlood, loadAftermath } = await import('./aftermath.ts');
const { loadArmies } = await import('./armies.ts');

/** A file of `cells` with nothing painted in them. */
function empty(cells: number, extra: number) {
  const out = new ArrayBuffer(12 + extra + 4 * (cells + 1));
  new Uint32Array(out, 0, 3).set([0x32524f44, cells, extra]);
  return new Uint8Array(deflateSync(new Uint8Array(out)));
}
const stands = LOOKS * 122 * 8;
const falls = empty(7824, 22 * 4 * 8 * 29 + (3984 + 1) * 4);
const files = new Map<string, [ArtName, () => Promise<unknown>, Uint8Array<ArrayBuffer>]>();
const serve = (name: ArtName, file: Uint8Array<ArrayBuffer>, held: Promise<unknown> = Promise.resolve()) =>
  files.set(artAt(name), [name, () => held, file]);

let asked: ArtName[] = [];
mock.method(globalThis, 'fetch', async (url: string) => {
  const [name, held, file] = files.get(url)!;
  asked.push(name);
  await held();
  return new Response(file);
});
const settle = async () => {
  for (let turn = 0; turn < 20; turn++) await new Promise((done) => setTimeout(done, 1));
};

test("the falls' other looks are asked for once, by what follows them, and not with the falls", async () => {
  serve('mission/aftermath/dorset', falls);
  serve('mission/aftermath/dorset-ranks', empty(rankCells(TAKES.Dorset), 0));
  await loadAftermath(true);
  await settle();
  assert.deepEqual(asked, ['mission/aftermath/dorset']);
  for (let frame = 0; frame < 3; frame++) followBlood(true, 'Dorset');
  await settle();
  assert.deepEqual(asked, ['mission/aftermath/dorset', 'mission/aftermath/dorset-ranks']);
});

test("a fight's armies start on their falls' other looks once every soldier of both is in", async () => {
  asked = [];
  let arrive = () => {};
  const late = new Promise<void>((resolve) => (arrive = resolve));
  serve('mission/aftermath/crimson', falls);
  serve('mission/aftermath/crimson-ranks', empty(rankCells(TAKES.Crimson), 0));
  serve('mission/soldiers/crimson', empty(stands, 2 * stands));
  serve('mission/aftermath/jovian', falls);
  serve('mission/aftermath/jovian-ranks', empty(rankCells(TAKES.Jovian), 0));
  serve('mission/soldiers/jovian', empty(stands, 2 * stands), late);
  const loading = loadArmies(['Crimson', 'Jovian'], true);
  await settle();
  const first = [...asked];
  arrive();
  await loading;
  await settle();
  assert.equal(first.length, 4);
  assert.deepEqual(asked.slice(4), ['mission/aftermath/crimson-ranks', 'mission/aftermath/jovian-ranks']);
});
