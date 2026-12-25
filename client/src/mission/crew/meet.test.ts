import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { basis, project } from '../render/geometry.ts';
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
            ? 'export const silhouette=(pose)=>({dark:pose.look})'
            : specifier === './even.ts'
              ? 'export const even=(ctx,sprite)=>ctx.drawImage(sprite)'
              : '';
    return stub
      ? { url: 'data:text/javascript,' + encodeURIComponent(stub), shortCircuit: true }
      : next(specifier, context);
  },
});

const { meet } = await import('./meet.ts');
type Roles = Parameters<typeof meet>[5];

const commander = { skin: 0 } as unknown as Parameters<typeof meet>[4][0];
const recruit = { skin: 3 } as unknown as typeof commander;
const cam = { x: 0, y: 1.4, z: -7, yaw: 0, pitch: -0.1, fov: 0.9 };
const at = (x: number, z: number, more: object = {}) => ({ x, z, faces: 0, clip: 'idle' as const, t: 0, ...more });

interface Drawn {
  x: number;
  alpha: number;
  look?: object;
  dark?: object;
  direction?: number;
}
/** What is drawn of the two, in order, without their shadows. */
function drawn(roles: Roles, view = cam) {
  const seen: Drawn[] = [];
  let x = 0;
  const kept: number[] = [];
  const blank = () => {};
  const pen = {
    globalAlpha: 1,
    save() {
      kept.push(this.globalAlpha);
    },
    restore() {
      this.globalAlpha = kept.pop()!;
    },
    translate: (n: number) => (x = n),
    scale: blank,
    createRadialGradient: () => ({ addColorStop: blank }),
    fillRect: blank,
    transform: blank,
    // A shadow is drawn before each of them, on a canvas of its own.
    drawImage(cell: object) {
      if (!('getContext' in cell)) seen.push({ x, alpha: this.globalAlpha, ...cell });
    },
  };
  meet(pen as unknown as Pen, view, 768, 432, [commander, recruit], roles);
  return seen;
}

test('each stands on their own mark, the farther one drawn first', () => {
  for (const [near, far] of [
    [commander, recruit],
    [recruit, commander],
  ]) {
    const zOf = (who: unknown) => (who === near ? -9 : -12);
    const seen = drawn([at(1.16, zOf(commander)), at(-1.16, zOf(recruit))]);
    assert.deepEqual(
      seen.map(({ look }) => look),
      [far, near],
    );
    for (const { look, x } of seen) {
      const mark = project(cam, basis(cam), look === commander ? 1.16 : -1.16, 0, zOf(look), 768, 432);
      assert.ok(Math.abs(x - mark.x) < 1e-9);
    }
  }
});

test('whoever is wholly in the dark shows nothing of themselves, and comes out of it as the light finds them', () => {
  const seen = (shade: number) => drawn([at(1.16, -9, { shade }), at(-1.16, -12)]).slice(1);
  assert.deepEqual(
    seen(1).map(({ dark, look }) => [dark, look]),
    [[commander, undefined]],
  );
  const half = seen(0.4);
  assert.deepEqual(
    half.map(({ dark, look }) => [dark, look]),
    [
      [undefined, commander],
      [commander, undefined],
    ],
  );
  assert.equal(half[1]!.alpha, 0.4);
  assert.deepEqual(
    seen(0).map(({ look }) => look),
    [commander],
  );
});

test('they keep facing the same way on the deck as the camera goes round them, but for a player’s own turn', () => {
  const direction = (faces: object | number, yaw: number) =>
    drawn([at(1.16, -9, { faces }), at(-1.16, -12)], { ...cam, yaw, x: -2 * yaw }).find(
      ({ look }) => look === commander,
    )!.direction;
  assert.equal(direction(0, 0), 0);
  assert.equal(direction(0, Math.PI / 4), 1);
  assert.equal(direction(-Math.PI / 4, Math.PI / 4), 0);
  assert.equal(direction({ turned: 5 }, 0), 5);
  assert.equal(direction({ turned: 5 }, Math.PI / 4), 5);
});
