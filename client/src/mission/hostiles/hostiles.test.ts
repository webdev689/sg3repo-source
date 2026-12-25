import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// One page of each kind, whose clips are longer than what is kept. The other bodies have no part in it.
const clip = (count: number) => ({ base: 0, count, duration: 10, loop: false });
const page = { w: 208, h: 172, n: 1, cols: 16 };
const tables = {
  'mission/hostiles/data': {
    pages: { bulwark: { ...page, anims: { '0_awaken_0': clip(100) } }, cyst: page, husk: page, skitter: page },
    variants: {},
    awaken: Array(100).fill(Array(3).fill([0, 0])),
    contacts: [],
  },
  'mission/bulwark/data': {
    pages: { bulwark: { ...page, anims: { '0_idle_0': clip(100) }, sites: [], contacts: [] } },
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
globalThis.OffscreenCanvas = class {
  readonly getContext = () => (made++, { canvas: this, drawImage() {} });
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
