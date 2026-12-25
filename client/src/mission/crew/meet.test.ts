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
  /** How their shadow leans from the boots, as the canvas is given it. */
  lean: readonly number[];
  look?: object;
  dark?: object;
  direction?: number;
}
/** What is drawn of the two, in order, each with their shadow's lean. */
function drawn(roles: Roles, view = cam) {
  const seen: Drawn[] = [];
  let x = 0;
  let lean: number[] = [];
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
    transform: (...by: number[]) => (lean = by),
    // A shadow is drawn before each of them, on a canvas of its own.
    drawImage(cell: object) {
      if (!('getContext' in cell)) seen.push({ x, alpha: this.globalAlpha, lean, ...cell });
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

test('whoever is behind the camera is not drawn, wherever in the picture they would fall', () => {
  for (const x of [-1.16, 0, 1.16])
    for (const z of [-6.5, 30]) {
      const looks = (roles: Roles) => drawn(roles).map(({ look }) => look);
      assert.deepEqual(looks([at(1.16, -9), at(x, z)]), [commander]);
      assert.deepEqual(looks([at(x, z), at(-1.16, -9)]), [recruit]);
    }
});

test('a shadow runs along the deck from the boots, though its far end is behind the camera', () => {
  // Over the commander's shoulder to the recruit, as the talk of the Foundries is filmed.
  const over = { x: 2.2, y: 1.63, z: -8.75, yaw: -0.998, pitch: -0.075, fov: 0.92 };
  const { lean } = drawn([at(1.16, -9.82), at(-1.16, -9.82)], over).at(-1)!;
  const deck = (x: number, z: number) => project(over, basis(over), x, 0, z);
  const boots = deck(1.16, -9.82);
  // Where the ceiling strip throws the shadow of a shin, 8 pixels of the rig up.
  const [shin, strip] = [8 * 0.031, { x: -2.01, y: 4.67, z: -10.494 }];
  const reach = shin / (strip.y - shin);
  const cast = deck(1.16 + (1.16 - strip.x) * reach, -9.82 + (-9.82 - strip.z) * reach);
  const [x, y] = [boots.x - lean[2]! * shin * boots.k, boots.y - lean[3]! * shin * boots.k];
  const off = Math.hypot(x - cast.x, y - cast.y) / Math.hypot(cast.x - boots.x, cast.y - boots.y);
  // A flat lean cannot follow the perspective, so it runs up to about twice as long at the boots.
  assert.ok(off < 1.3, `${off} of its length off`);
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
