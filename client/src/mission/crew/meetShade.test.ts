import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { test } from 'node:test';
import { ART, artAt } from '../../platform/art.ts';
import { basis, project } from '../render/geometry.ts';
import { load } from './atlas.ts';
import type { Pen } from './pen.ts';

// The picture is drawn as it is, not through the canvas that sizes it.
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === './even.ts'
      ? { url: 'data:text/javascript,export const even=(ctx,sprite)=>ctx.drawImage(sprite)', shortCircuit: true }
      : next(specifier, context),
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage)
  test('Venn casts the current cell from his boots, keeping the same exposure through a zoom', async (t) => {
    const copies: unknown[] = [],
      masks: unknown[] = [];
    const gradients = () => ({ addColorStop() {} });
    globalThis.OffscreenCanvas = class {
      readonly canvas = this;
      getContext = () => this;
      createImageData = (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
      createLinearGradient = gradients;
      drawImage = (source: unknown) => copies.push(source);
      putImageData() {}
      globalCompositeOperation = 'source-over';
      fillRect() {
        assert.equal(this.globalCompositeOperation, 'source-in');
        masks.push(this);
      }
    } as unknown as typeof OffscreenCanvas;
    t.mock.method(globalThis, 'fetch', (url: string) => {
      const name = url === artAt('mission/crew/rig') ? 'mission/crew/rig' : 'mission/crew/skin';
      return Promise.resolve(new Response(readFileSync(join(stage, ART[name][0]))));
    });
    const { meet } = await import('./meet.ts');
    await load();
    const draws: unknown[] = [];
    const positions: number[][] = [];
    const casts: number[][] = [];
    const pen = {
      globalAlpha: 1,
      save() {},
      restore() {},
      scale() {},
      fillRect() {},
      createRadialGradient: gradients,
      translate: (...at: number[]) => positions.push(at),
      transform: (...at: number[]) => casts.push(at),
      drawImage: (source: unknown) => draws.push(source),
    } as unknown as Pen;
    const cam = { x: -3.25, y: 1.6, z: -10.2, yaw: 1.54, pitch: -0.008, fov: 0.93 };
    const look = { face: 0, skin: 2, hair: 1, beard: 1, color: 1, headset: 1, outfit: 1 };
    // The recruit is out of the picture, off to port.
    const role = { x: 2.43, z: -8.62, faces: -Math.PI / 2 };
    // Only a walk lifts his soles: he walks two cycles of it, then talks.
    const paint = (age: number) => {
      const clip = age < 1.92 ? 'walk' : 'talk';
      meet(
        pen,
        cam,
        768,
        432,
        [look, look],
        [
          { ...role, clip, t: age },
          { ...role, x: -40, clip: 'talk', t: 0 },
        ],
      );
      assert.equal(masks.at(-1), draws.at(-2));
      assert.equal(copies.at(-1), draws.at(-1));
    };
    paint(0);
    const sole = project(cam, basis(cam), 2.43, 0, -8.62);
    assert.deepEqual(positions[0], [sole.x, sole.y]);
    assert.equal(draws.length, 2);
    assert.notEqual(draws[0], draws[1]);
    // The ceiling strip leaves the shadow behind him and away from the table.
    assert.ok(casts[0]![2]! < 0 && casts[0]![3]! > 0);
    assert.deepEqual(casts[0]!.slice(4), [0, 0]);
    cam.fov = 0.8;
    paint(0);
    assert.equal(copies.length, 1);
    assert.notDeepEqual(positions[0], positions[3]);
    for (const age of [0.24, 3, 9]) paint(age);
    assert.equal(copies.length, 4);
    assert.notDeepEqual(positions[1], positions[7]);
    assert.deepEqual(positions.slice(-2), positions.slice(-5, -3));
    assert.equal(masks.length, copies.length);
  });
else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
