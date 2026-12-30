import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { WeaponSkin } from '../../../../shared/armory.ts';
import { type ArmoryChoice, type ArmoryState, artSight, type Foundry, skinned } from '../../platform/armory.ts';
import { metalColour } from '../../platform/weaponEnamel.ts';
import { retryMs } from '../fetch.ts';
import type { G } from '../render/g.ts';
import { active, firearmIcon, loadFirearms, lookup, selectView } from './firearmAtlas.ts';

const settle = () => new Promise((done) => setImmediate(done));
const serve = (table: object) => Object.assign(globalThis, { fetch: () => Promise.resolve(Response.json(table)) });
const icon = { icon: '', icon64: '' };

/** A picture in memory, which stands for a decoded sheet and for the canvas one is painted on. */
class Page {
  static canvases = 0;
  readonly canvas = this;
  closed = false;
  readonly width: number;
  readonly height: number;
  pixels: Uint32Array;
  constructor(width: number, height: number, pixels?: readonly number[]) {
    [this.width, this.height] = [width, height];
    this.pixels = Uint32Array.from(pixels ?? Array<number>(width * height).fill(0));
    if (!pixels) Page.canvases++;
  }
  getContext = () => this;
  drawImage(from: Page) {
    this.pixels.set(from.pixels);
  }
  getImageData(x: number, _y: number, w: number, h: number) {
    return { data: new Uint8ClampedArray(this.pixels.slice(x, x + w * h).buffer) };
  }
  putImageData({ data }: { data: Uint8ClampedArray }, x: number) {
    this.pixels.set(new Uint32Array(data.buffer), x);
  }
  transferToImageBitmap = () => this;
  close() {
    this.closed = true;
  }
}
const rgba = (red: number, green: number, blue: number, alpha = 255) =>
  ((alpha << 24) | (blue << 16) | (green << 8) | red) >>> 0;

test("a skin is laid on the gun's own tiles alone, once, as its sheet is decoded", async () => {
  const steel = rgba(100, 100, 100);
  const glint = rgba(250, 250, 250);
  // The gun's resting picture with its soft edge, its shot, its reload, then an arm, a glass sight and a flash.
  const sheet = [steel, rgba(100, 100, 100, 128), steel, glint, steel, steel, steel];
  const at = [[0, 0, 2, 1], ...[2, 3, 4, 5, 6].map((x) => [x, 0, 1, 1])];
  const cel = (tile: number) => [tile, 0, 0];
  const layer = (rest: number, shot = rest, pose = rest) => ({
    ...{ held: cel(rest), aim: null, shot: [[cel(shot), null], [null]], poses: [cel(pose), cel(rest)] },
  });
  const view = { ...icon, ...layer(0, 1, 2), hands: [layer(3)], optic: layer(4), bursts: [[[cel(5)]], [[null]]] };
  serve({ Test: { sheet: '', at, views: [view, view] } });
  const decoded: Page[] = [];
  Object.assign(globalThis, {
    OffscreenCanvas: Page,
    createImageBitmap: () => Promise.resolve(decoded[decoded.push(new Page(7, 1, sheet)) - 1]),
  });
  await loadFirearms();
  decoded.length = 0;
  const shown = async (finish?: WeaponSkin) => {
    for (let frame = 0; frame < 3; frame++) {
      selectView('Test', frame % 2, finish);
      await settle();
    }
    assert.ok(selectView('Test', 0, finish));
    return active!.sheet as unknown as Page;
  };
  assert.equal(await shown(), decoded[0], 'a gun with no skin is drawn from the sheet itself');
  assert.equal(Page.canvases, 0);
  const dusk = await shown('dusk');
  const purple = rgba(124, 93, 144);
  const pale = rgba(227, 216, 227);
  assert.deepEqual([...dusk.pixels], [purple, rgba(124, 93, 144, 128), purple, pale, steel, steel, steel]);
  assert.deepEqual([decoded.length, Page.canvases], [2, 1], 'decoded once more, and copied once');
  assert.ok(decoded.every((plain) => plain.closed) && !dusk.closed, 'one sheet is held at a time');
  assert.equal((await shown('solar')).pixels[0], rgba(186, 115, 70));
  assert.ok(dusk.closed);
  assert.equal((await shown()).pixels[0], steel);
});

test('changing animated finishes on one gun retains its sheet and never hides it between frames', async () => {
  const view = { ...icon, held: [0, 0, 0], aim: null, shot: [[], []], poses: [] };
  serve({ Study: { sheet: '', at: [[0, 0, 1, 1]], views: [view] } });
  const decode = () => Promise.resolve(new Page(1, 1));
  Object.assign(globalThis, { OffscreenCanvas: Page, createImageBitmap: decode });
  await loadFirearms();
  selectView('Study', 0, 'nebula');
  selectView('Study', 0, 'faultline');
  await settle();
  assert.equal(active!.finish, 'faultline');
  const original = active!.sheet;
  for (const finish of ['nebula', 'undertow', 'faultline'] as const) {
    assert.ok(selectView('Study', 0, finish));
    assert.equal(active!.sheet, original);
    assert.equal(active!.finish, finish);
  }
  assert.equal(selectView('Study', 0, 'solar'), undefined);
  await settle();
  assert.notEqual(active!.sheet, original, 'the static coating uses its own bake');
});

test('HUD finishes coat the housing once and leave glass, lenses and transparency intact', async () => {
  const steel = metalColour(0xff46352a);
  const glass = [rgba(81, 69, 111), rgba(233, 23, 44, 128), rgba(9, 196, 114), 0];
  serve({ Test: { views: [icon] } });
  Object.assign(globalThis, {
    OffscreenCanvas: Page,
    createImageBitmap: () => Promise.resolve(new Page(5, 1, [steel, ...glass])),
  });
  await loadFirearms();
  const before = Page.canvases;
  const pixels = (finish?: WeaponSkin) => [...(firearmIcon('Test', 0, true, finish) as unknown as Page).pixels];
  for (const finish of ['solar', 'dusk', 'glacier', 'solar'] as const) {
    const expected = skinned(steel, finish) >>> 0;
    assert.notEqual(expected, steel);
    assert.deepEqual(pixels(finish), [expected, ...glass]);
  }
  assert.equal(Page.canvases - before, 3, 'one copy for each finish asked for');
  assert.deepEqual(pixels(), [steel, ...glass], 'the picture itself stays as it was drawn');
});

test('a gun waiting on its carrier wears the skin that the hand then shows', async () => {
  const steel = metalColour(0xff46352a);
  const view = { ...icon, held: [0, 0, 0], aim: null, shot: [[null], [null]], poses: [] };
  serve({ Rouge: { sheet: '', at: [[0, 0, 2, 1]], views: [view] } });
  const decode = () => Promise.resolve(new Page(2, 1, [steel, 0]));
  Object.assign(globalThis, { OffscreenCanvas: Page, createImageBitmap: decode });
  await loadFirearms();
  const { pickup } = await import('./pickup.ts');
  const shown: Page[] = [];
  const g = { rod() {}, box() {}, glow() {}, sprite: (art: Page) => shown.push(art) } as unknown as G;
  for (const finish of ['solar', 'dusk', undefined] as const) {
    const arm = { foundry: 'Crimson', weapon: 'Rouge', variant: 4, sight: 0, tuning: {}, skin: finish };
    pickup(g, 'Crimson', 0, 0, 0, 0, 1, arm as unknown as ArmoryState);
    await settle();
  }
  assert.deepEqual(
    shown.map(({ pixels }) => pixels[0]),
    [skinned(steel, 'solar') >>> 0, skinned(steel, 'dusk') >>> 0, steel],
  );
});

test("each sight fitted shows the gun's own drawing for it, in whatever order the pack keeps them", async () => {
  const views = [1, 2, 3, 4].map((zoom) => ({ ...icon, zoom }));
  serve({ Rouge: { views }, Oracle: { views }, Longwatch: { views: views.slice(0, 3) } });
  Object.assign(globalThis, { createImageBitmap: () => Promise.resolve({ close() {} }) });
  await loadFirearms();
  const drawing = (foundry: Foundry, weapon: string, kept: Partial<ArmoryChoice> = { tuning: {} }) =>
    [0, 1, 2, 3].map((sight) => lookup(weapon, artSight({ foundry, variant: 4, sight, ...kept }))!.zoom - 1);
  assert.deepEqual(drawing('Crimson', 'Rouge'), [0, 3, 1, 2]);
  assert.deepEqual(drawing('Jovian', 'Oracle'), [0, 1, 2, 3]);
  assert.deepEqual(drawing('Dorset', 'Longwatch'), [0, 1, 2, 0], 'its scope is in its first drawing');
  assert.deepEqual(drawing('Crimson', 'Rouge', {}), [0, 1, 2, 3], "the practice kit counts the pack's own order");
  assert.equal(lookup('Longwatch', 3)!.zoom, 1, 'and a sight a gun has no drawing for shows its first');
});

test('a gun whose sheet fails to decode is drawn again once a later try works', async (context) => {
  let fails = false;
  let now = 1000;
  serve({ Late: { sheet: '', at: [[0, 0, 1, 1]], views: [icon] } });
  context.mock.method(performance, 'now', () => now);
  const warned = context.mock.method(console, 'warn', () => undefined);
  const decode = () => (fails ? Promise.reject(new Error('out of memory')) : Promise.resolve({ close() {} }));
  Object.assign(globalThis, { createImageBitmap: decode });
  await loadFirearms();
  fails = true;
  assert.equal(selectView('Late', 0), undefined);
  await settle();
  assert.equal(warned.mock.callCount(), 1);
  assert.equal(selectView('Late', 0), undefined, 'the frame still draws, without the gun');
  await settle();
  assert.equal(warned.mock.callCount(), 1, 'and asks again only after a pause');
  fails = false;
  now += retryMs;
  selectView('Late', 0);
  await settle();
  assert.ok(selectView('Late', 0));
});
