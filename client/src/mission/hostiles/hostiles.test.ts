import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { paintBoss, type BossCel } from './bossForms.ts';

// One page of each kind, whose clips are longer than what is kept. The other bodies have no part in it.
const clip = (count: number) => ({ base: 0, count, duration: 10, loop: false });
const page = { w: 208, h: 172, n: 1, cols: 16 };
const sockets = [
  [56, 64],
  [152, 64],
  [104, 110],
];
const anchors = [
  [89, 165],
  [64, 159],
  [119, 165],
  [144, 159],
  [45, 166],
  [32, 167],
  [19, 166],
  [162, 166],
  [176, 167],
  [189, 166],
].map(([x, y]) => [x, y, 1, 8]);
const tables = {
  'mission/hostiles/data': {
    pages: { bulwark: { ...page, anims: { '0_awaken_0': clip(100) } }, cyst: page, husk: page, skitter: page },
    variants: {},
    awaken: Array(100).fill(Array(3).fill([0, 0])),
    contacts: [],
  },
  'mission/bulwark/data': {
    pages: {
      bulwark: {
        ...page,
        anims: { '0_idle_0': clip(100) },
        sites: Array(100).fill(sockets),
        contacts: Array(100).fill(anchors),
      },
    },
    variants: ['bulwark'],
    endings: {},
  },
};
const none = 'export const loadFlickerArt=()=>{},beginFlicker=loadFlickerArt,loadSoldiers=loadFlickerArt,';
const stands: Record<string, string> = {
  './flickerArt.ts': none,
  './soldier.ts': none,
  './soldierLooks.ts': `${none}beginSoldiers=loadFlickerArt`,
  './blood.ts': `${none}loadBlood=loadFlickerArt`,
  './lattice.ts': 'export class LatticeBank{}',
  '../fetch.ts': `export const inflated=()=>{},artPicture=()=>({}),artTable=(name)=>(${JSON.stringify(tables)})[name]`,
};
registerHooks({
  resolve: (specifier, context, next) =>
    specifier in stands && context.parentURL?.endsWith('/hostiles.ts')
      ? {
          url: `data:text/javascript,${encodeURIComponent(stands[specifier]!.replace(/,$/, ''))}`,
          shortCircuit: true,
        }
      : next(specifier, context),
});
let made = 0;
const frames = new WeakMap<object, Uint32Array>();
globalThis.OffscreenCanvas = class {
  readonly getContext = () => (
    made++,
    {
      canvas: this,
      drawImage() {},
      getImageData: () => ({ data: new Uint8ClampedArray(208 * 172 * 4).fill(255) }),
      putImageData: ({ data }: ImageData) => frames.set(this, new Uint32Array(data.buffer)),
    }
  );
} as unknown as typeof OffscreenCanvas;
const { Hostiles } = await import('./hostiles.ts');

test("the Bulwark's last 128 cels are kept, whether of its awakening or of the fight", async () => {
  await Hostiles.ready;
  const cel = (action: string, i: number) => Hostiles.frame('bulwark', action, (i + 0.5) / 10);
  const [first, second] = [cel('awaken', 0), cel('awaken', 1)];
  for (let i = 2; i < 100; i++) cel('awaken', i);
  for (let i = 0; i < 28; i++) cel('idle', i);
  assert.equal(made, 128);
  assert.equal(cel('awaken', 0), first);
  assert.equal(made, 128, 'a cel still kept is not painted again');
  cel('idle', 28);
  assert.equal(cel('awaken', 0), first, 'the one just shown stays');
  assert.notEqual(cel('awaken', 1), second, 'the one shown longest ago is let go');
  assert.equal(made, 130);
});

test('all forms use their own immutable cel with the same native strike organs and contacts', async () => {
  await Hostiles.ready;
  const sampled = new Set<string>();
  const call = (form: 'bulwark' | 'ravager' | 'amalgation' | 'tyrant') =>
    Hostiles.frame('bulwark', 'idle', 0, 0, 0, undefined, form);
  assert.equal(Hostiles.frame('bulwark'), call('bulwark'));
  for (const form of ['bulwark', 'ravager', 'amalgation', 'tyrant'] as const) {
    const cel = call(form);
    const pixels = frames.get(cel)!;
    assert.equal(call(form), cel);
    for (const [u, v, r] of Hostiles.pointsAt()) {
      const cx = Math.round(u * 208),
        cy = Math.round((1 - v) * 172);
      for (let y = -13; y <= 13; y++)
        for (let x = -13; x <= 13; x++)
          if (x * x + y * y <= (r * 172) ** 2) assert.equal(pixels[(cy + y) * 208 + cx + x], 0xffffffff);
    }
    assert.deepEqual(Hostiles.contactsAt(), anchors);
    sampled.add(pixels.subarray(0, 208 * 60).join(','));
  }
  assert.equal(sampled.size, 4);
});

test('the exposed core survives a slam and both deaths retain the host pigment across rupture', () => {
  for (const form of ['bulwark', 'ravager', 'amalgation', 'tyrant'] as const) {
    const paint = (action: string, frame: number) => {
      const pixels = new Uint32Array(208 * 172).fill(0xff2420c0);
      const cel: BossCel = {
        form,
        sites: [
          [54, 77],
          [154, 77],
          [104, 118],
        ],
        contacts: Array.from({ length: 10 }, () => [95, 155, 1, 8] as const),
        action,
        mask: 3,
        frame,
        phase: frame / 83,
      };
      paintBoss(pixels, 208, 172, cel);
      assert.equal(pixels[208 * 118 + 104], 0xff2420c0);
      return pixels;
    };
    assert.notDeepEqual(paint('attack', 0), paint('attack', 9));
    for (const action of ['death', 'deathR']) {
      const first = paint(action, 30),
        next = paint(action, 31);
      // A strip of host tissue just below the ribs, clear of both the new form and its sockets.
      assert.equal(first[208 * 147 + 104], next[208 * 147 + 104]);
      assert.deepEqual(first, paint(action, 30));
    }
  }
});
