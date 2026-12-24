import assert from 'node:assert/strict';
import { test } from 'node:test';
import { barrels } from './barrels.ts';
import { handguns } from './handgunKick.ts';
import { aimFlash, cel, clearFlash, hasBurst, hipFlash, turnFlash } from './muzzleFlash.ts';

const sheet = () => new Uint8ClampedArray(cel.width * cel.height * 4);
const pos = (x: number, y: number) => 4 * (y * cel.width + x);
const get = (d: Uint8ClampedArray, x: number, y: number) => [...d.subarray(pos(x, y), pos(x, y) + 4)];
const empty = [0, 0, 0, 0];
const hot = [255, 251, 234, 255];
const ray = [214, 140, 40, 255];
const steel = [40, 50, 70, 255];

// Where the brightest texel of each flash sits in the Armory v13 R5 art, from the resting muzzle.
const painted = {
  Horizon: [[0, -5], [-1, -6], [-2, -7]],
  Firmament: [[2, -4], [1, -5], [-1, -7]],
  Oracle: [[0, -3], [-1, -4], [-3, -6]],
  Warden: [[3, -3], [1, -3], [-1, -5]],
} as const; // prettier-ignore

test('every Jovian hip flash burns on its muzzle for as long as it is lit, and its sparks fly on from there', () => {
  for (const [weapon, cores] of Object.entries(painted)) {
    for (const [i, [x, y]] of cores.entries()) {
      const [dx, dy] = hipFlash(weapon, i + 1);
      assert.deepEqual([x + dx, y + dy], [-1, -1], `${weapon} ${i + 1}`);
    }
    for (const tick of [4, 5, 6]) assert.deepEqual(hipFlash(weapon, tick), hipFlash(weapon, 3));
  }
  for (const weapon of ['Furrow', 'Thresher', 'Solstice', 'Sickle', 'Claret', 'Sentry', 'Carmine'])
    assert.deepEqual(hipFlash(weapon, 1), [0, 0], weapon);
});

test('every other shot turns a flash over about its core, but never a beam off its barrel', () => {
  const turned = (weapon: string) => {
    let found: number[] | undefined;
    const c = { transform: (...m: number[]) => (found = m) } as unknown as OffscreenCanvasRenderingContext2D;
    turnFlash(c, weapon, 2, -3);
    return found;
  };
  for (const weapon of ['Claret', 'Rouge', 'Horizon', 'Oracle']) {
    const [a, b, c, d, e, f] = turned(weapon)! as [number, number, number, number, number, number];
    const to = (x: number, y: number) => [a * x + c * y + e, b * x + d * y + f];
    const [x, y] = [barrels[weapon]![0] + 2 - 1, barrels[weapon]![1] - 3 - 1];
    assert.deepEqual(to(x, y), [x, y], `${weapon}'s core stays on its muzzle`);
    assert.deepEqual(to(x - 9, y - 2), [x - 2, y - 9], weapon);
  }
  for (const weapon of ['Furrow', 'Solstice', 'Sickle']) assert.equal(turned(weapon), undefined, weapon);
  for (const weapon of Object.keys(handguns)) assert.equal(turned(weapon), undefined, `${weapon} keeps its own`);
});

test('down the sights the hip flash burns on the bore, behind the post, the glass and the reticle', () => {
  const [px, py] = barrels.Horizon!;
  const hip = sheet(),
    aim = sheet();
  hip.set(hot, pos(px, py - 5));
  hip.set(hot, pos(px, py - 6));
  hip.set(ray, pos(px - 4, py - 5));
  hip.set(ray, pos(px - 2, py - 3));
  aim.set(steel, pos(96, 56));
  aim.set([0, 100, 200, 51], pos(92, 57));
  aimFlash('Horizon', 1, aim, hip, [96, 57]);
  assert.deepEqual(get(aim, 96, 57), hot);
  assert.deepEqual(get(aim, 96, 56), steel, 'the post stays in front');
  assert.deepEqual(get(aim, 92, 57), [171, 132, 72, 255], 'a fifth of the glass tints the ray');
  assert.deepEqual(get(aim, 94, 59), ray);
  assert.deepEqual(get(aim, 98, 59), ray, 'the quarter behind the hip barrel is complete');
  assert.deepEqual(get(aim, 100, 57), empty, 'and only that quarter');
});

test('a beam runs straight ahead down the sights, so none of it crosses the view', () => {
  for (const [weapon, x, y] of [
    ['Solstice', 91, 57],
    ['Sickle', 91, 61],
  ] as const) {
    const [px, py] = barrels[weapon]!;
    const hip = sheet(),
      aim = sheet();
    const cx = px + (weapon === 'Solstice' ? -1 : 2),
      cy = py - 2;
    for (let u = 1; u < 30; u++) hip.set(hot, pos(cx - u, cy - Math.round(u / 2)));
    hip.set(hot, pos(cx, cy));
    hip.set(ray, pos(cx + 5, cy + 2));
    aimFlash(weapon, 1, aim, hip, [96, 59]);
    assert.deepEqual(get(aim, 96, 59), hot);
    assert.deepEqual(get(aim, 101, 61), ray);
    assert.deepEqual(get(aim, x, y), ray);
    let lit = 0;
    for (let i = 3; i < aim.length; i += 4) if (aim[i]) lit++;
    assert.equal(lit, 3, weapon);
  }
});

test('clearing an aimed cel keeps the gun where its recoil left it and takes out only the flash', () => {
  const rest = sheet(),
    aim = sheet();
  const glass = [20, 40, 60, 40];
  rest.set(steel, pos(96, 60));
  rest.set(glass, pos(90, 50));
  aim.set(steel, pos(97, 56));
  aim.set(hot, pos(91, 46));
  aim.set(ray, pos(120, 90));
  clearFlash(aim, rest, [1, -4], (_i, x) => x < 110);
  assert.deepEqual(get(aim, 97, 56), steel);
  assert.deepEqual(get(aim, 91, 46), glass);
  assert.deepEqual(get(aim, 120, 90), ray, 'a moving feed is no flash');
});

test('the guns whose art already shows the flash on the bore are left alone', () => {
  for (const weapon of ['Claret', 'Sanguine', 'Rouge', 'Insurgent', 'Longwatch', 'Undertow'])
    for (const sight of [0, 1, 2]) assert.ok(!hasBurst(weapon, sight), weapon);
  for (const weapon of [...Object.keys(painted), 'Furrow', 'Thresher', 'Solstice', 'Sickle', 'Breacher'])
    for (const sight of [0, 1, 2]) assert.ok(hasBurst(weapon, sight) && barrels[weapon], weapon);
  // Their open sights show it there, and their optics round the dot.
  for (const weapon of ['Sentry', 'Barrage'])
    assert.deepEqual(
      [0, 1, 2].map((sight) => hasBurst(weapon, sight)),
      [false, true, true],
      weapon,
    );
});
