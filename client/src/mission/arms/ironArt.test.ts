import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { FOUNDRY_MODELS, type WeaponSkin } from '../../../../shared/armory.ts';
import { skinned } from '../../platform/armory.ts';
import { drawSight, sightFor, type Sight, type SightOptions } from './sights.ts';

// RGBA of the four approved plates, before the live point, captured at native
// resolution. No browser font, transform or interpolation enters the comparison.
const approved = new Map([
  ['Claret', '22ea0528cc3cf507'],
  ['Horizon', 'c6507e7426c0a1e8'],
  ['Furrow', '2332328c80ec1876'],
  ['Sentry', '46db844fa944372e'],
]);
const digest = (bytes: Uint8ClampedArray) => createHash('sha256').update(bytes).digest('hex').slice(0, 16);
const view = { turns: false, zoom: 1 };
const firing = { moving: false, steady: false, tick: 0, shift: [0, 0], fill: 1, finish: undefined } as const;

// A write-only drawing surface. Record the material pass separately from
// the mark and the light composites so reads on the draw path fail.
class Surface {
  pixels = new Uint8ClampedArray();
  canvas = this;
  globalAlpha = 1;
  globalCompositeOperation = 'source-over';
  fillStyle = '';
  layers: Surface[] = [];
  fills: [string, string, number][] = [];
  getContext = (kind: string) => {
    assert.equal(kind, '2d');
    return this;
  };
  createImageData(w: number, h: number) {
    return { data: new Uint8ClampedArray(w * h * 4) };
  }
  putImageData({ data }: { data: Uint8ClampedArray<ArrayBuffer> }) {
    this.pixels = data;
  }
  drawImage(layer: Surface) {
    if (this.globalCompositeOperation === 'copy') this.layers.length = this.fills.length = 0;
    this.layers.push(layer);
  }
  fillRect() {
    this.fills.push([this.globalCompositeOperation, this.fillStyle, this.globalAlpha]);
  }
}

function paint(s: Sight, finish?: WeaponSkin, options?: SightOptions, light?: [number, number, number]) {
  const plates: Surface[] = [];
  const pen = {
    save() {},
    restore() {},
    scale() {},
    transform() {},
    beginPath() {},
    arc() {},
    stroke() {},
    moveTo() {},
    lineTo() {},
    fill() {},
    fillStyle: '',
    imageSmoothingEnabled: true,
    drawImage(surface: Surface, ...box: number[]) {
      assert.equal(this.imageSmoothingEnabled, false);
      assert.deepEqual(box, [-40, -32, 80, 68]);
      plates.push(surface);
    },
  };
  drawSight(pen as unknown as OffscreenCanvasRenderingContext2D, s, view, { ...firing, finish }, options, light);
  assert.equal(plates.length, 1);
  return { surface: plates[0]!, mark: pen.fillStyle };
}

test('fifteen stock assemblies reach their own mounts, with the approved carbines and marks', (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'OffscreenCanvas');
  Object.defineProperty(globalThis, 'OffscreenCanvas', { value: Surface, configurable: true });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'OffscreenCanvas', original);
    else Reflect.deleteProperty(globalThis, 'OffscreenCanvas');
  });
  const silhouettes = new Set<string>();
  const mark = { Crimson: '#fff0cd', Dorset: '#fff3dc', Jovian: '#ff6257', Saturnian: '#c7ffe8' };
  for (const models of Object.values(FOUNDRY_MODELS))
    for (const weapon of models) {
      const turns = weapon === models[4],
        scope = weapon === 'Longwatch';
      const sight = sightFor(weapon, scope ? { ...view, glass: [44, 44, 44] } : { ...view, turns }, true)!;
      if (turns || scope) {
        assert.equal(sight.kind, turns ? 'projection' : 'scope');
        continue;
      }
      assert.equal(sight.kind, 'iron');
      const { surface, mark: tint } = paint(sight);
      assert.equal(tint, mark[sight.maker]);
      assert.equal(surface.pixels.length, 160 * 136 * 4);
      const expected = approved.get(weapon);
      if (expected) assert.equal(digest(surface.pixels), expected, weapon);
      const alpha = surface.pixels.filter((_, i) => i % 4 === 3);
      assert.ok(
        alpha.every((v) => v === 0 || v === 255),
        weapon,
      );
      const at = (x: number, y: number) => alpha[160 * (64 + 2 * y) + 80 + 2 * x];
      assert.equal(at(0, -1), 0, weapon + ' clear above the bore');
      assert.equal(at(0, 0), 255, weapon + ' blade on the bore');
      assert.equal(at(0, sight.mount - 54), 255, weapon + ' receiver overlap');
      silhouettes.add(digest(alpha));
      const custom = paint(sight, undefined, { mark: 'ring', colour: '#dd7722', size: 1.25 });
      assert.equal(custom.surface, surface);
      assert.equal(custom.mark, '#dd7722');
      const worn = paint(sight, 'solar');
      const uncoated = new Uint32Array(surface.pixels.buffer),
        coated = new Uint32Array(worn.surface.pixels.buffer);
      assert.ok(
        uncoated.some((v, i) => v !== coated[i] && coated[i] === skinned(v, 'solar') >>> 0),
        weapon + ' wears the receiver finish',
      );
      assert.deepEqual(
        worn.surface.pixels.filter((_, i) => i % 4 === 3),
        alpha,
        weapon,
      );
      assert.equal(worn.mark, tint);
    }
  assert.equal(silhouettes.size, 15);
  const sight = sightFor('Claret', view, true)!;
  const plain = paint(sight);
  const lit = paint(sight, undefined, undefined, [1, 0.4, 0.2]);
  assert.equal(lit.mark, plain.mark);
  assert.equal(lit.surface.layers[0], plain.surface);
  assert.deepEqual(lit.surface.fills, [['source-atop', '#ff6633', 0.16]]);
  const inserts = lit.surface.layers[1]!.pixels;
  const hot = (n: number) => Array.from(inserts.slice(n, n + 4));
  assert.deepEqual(hot(4 * (64 * 160 + 80 + 36)), [255, 223, 180, 255]);
  assert.equal(paint(sight, undefined, undefined, [0.5, 0.5, 0.5]).surface, lit.surface);
  assert.equal(paint(sight).surface, plain.surface);
});
