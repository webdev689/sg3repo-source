import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { basis, project } from '../render/geometry.ts';
import { bridgeView } from '../scene/boarding.ts';
import type { Pen } from './pen.ts';

globalThis.OffscreenCanvas = class {
  readonly getContext = () => ({
    canvas: this,
    createLinearGradient: () => ({ addColorStop() {} }),
    drawImage() {},
    fillRect() {},
  });
} as unknown as typeof OffscreenCanvas;

// Use the real projection and cast, recording the two rig surfaces instead of allocating a GPU.
registerHooks({
  resolve(specifier, context, next) {
    const stub =
      specifier === './body.ts'
        ? 'export const actor=()=>(look,clip,index,direction)=>({look,clip,index,direction})'
        : specifier === './atlas.ts'
          ? 'const poses=Array(16).fill(Array(8).fill({limbs:[]}));' +
            'export const rig={timing:{idle:{frames:1,ms:1000},walk:{frames:12,ms:80,travelPx:36},salute:{frames:16,ms:90}},' +
            'bones:{idle:poses,walk:poses,salute:poses}}'
          : specifier === './silhouette.ts'
            ? 'export const silhouette=()=>({hidden:true})'
            : specifier === './even.ts'
              ? 'export const even=(ctx,sprite)=>ctx.drawImage(sprite)'
              : '';
    return stub
      ? { url: 'data:text/javascript,' + encodeURIComponent(stub), shortCircuit: true }
      : next(specifier, context);
  },
});

const { aboard } = await import('./meet.ts');

test('the pan clears the letterbox and the debrief holds both actors above the captions', () => {
  for (const steady of [false, true]) {
    for (const scene of ['arrival', 'report'] as const) {
      for (let tick = 0; tick <= (scene === 'arrival' ? 372 : 1110); tick++) {
        const time = tick / 60;
        const cam = bridgeView(scene, time, steady);
        const travel = scene === 'arrival' ? 36 * 0.031 * Math.max(0, 1 - time / 0.96) : 0;
        for (const mark of [-1.16 - travel, 1.16]) {
          const p = project(cam, basis(cam), mark, 0, -9.82);
          if (p.x < -48 || p.x > 816) continue;
          const unit = p.k * 0.031;
          assert.ok(p.y - 63 * unit > 23, 'head clears upper bar');
          assert.ok(p.y + 3 * unit < (scene === 'arrival' ? 409 : 341), 'boots and shadows clear lower edge');
        }
      }
    }
  }
});

test('the recruit stays on their mark through the editor when an ultrawide view still sees them', () => {
  const recruit = { skin: 3 },
    officer = { skin: 0 };
  const frames: { x: number; look?: object; hidden?: boolean }[] = [];
  let x = 0;
  const blank = () => {};
  const pen = {
    save: blank,
    restore: blank,
    translate: (n: number) => (x = n),
    scale: blank,
    createRadialGradient: () => ({ addColorStop: blank }),
    fillRect: blank,
    transform: blank,
    // A shadow is drawn before each of them, on a canvas of its own.
    drawImage: (cell: object) => 'getContext' in cell || frames.push({ x, ...cell }),
  } as unknown as Pen;
  for (const preview of [false, true]) {
    const camera = bridgeView(preview ? 'portrait' : 'arrival', 6.2, false);
    aboard(pen, camera, 1536, 432, preview ? 0 : 6.2, recruit, officer, preview);
  }
  assert.equal(frames.length, 4);
  assert.deepEqual(
    frames.map((f) => f.look),
    [recruit, undefined, recruit, officer],
  );
  assert.equal(frames[1]!.hidden, true);
  assert.equal(frames[0]!.x, frames[2]!.x);
  assert.equal(frames[1]!.x, frames[3]!.x);
});
