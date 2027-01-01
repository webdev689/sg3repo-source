import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import type { CommanderDisplay } from '../../../shared/rooms/departures.ts';
import { Inspection } from '../mission/keel/inspection.ts';
import { Keel, type Registry } from '../mission/keel/keel.ts';
import { sightVessel } from './inspectVessel.ts';

const device = {} as GPUDevice;
const commander: CommanderDisplay = {
  alias: 'Wren',
  foundry: 'Jovian',
  vessel: 'Night Heron',
  livery: 13,
  modules: 63,
};
const union = {
  name: 'High Atlas',
  tag: 'ATLS',
  sigil: { base: 3, tint: 1, mark: 7, frame: 3 },
  rank: 'Officer',
  outfit: false,
  insignia: true,
};

function surface(t: TestContext) {
  const saved = globalThis.OffscreenCanvas;
  t.after(() => {
    globalThis.OffscreenCanvas = saved;
  });
  const texture = {} as GPUTexture;
  const picture = {} as ImageBitmap;
  const release = t.mock.fn();
  const gpu = {
    configure: (settings: GPUCanvasConfiguration) =>
      assert.deepEqual(settings, { device, format: 'rgba8unorm', alphaMode: 'premultiplied' }),
    getCurrentTexture: () => texture,
    unconfigure: release,
  };
  globalThis.OffscreenCanvas = class {
    constructor(width: number, height: number) {
      assert.deepEqual([width, height], [960, 540]);
    }
    readonly getContext = (kind: string) => {
      assert.equal(kind, 'webgpu');
      return gpu;
    };
    transferToImageBitmap() {
      return picture;
    }
  } as unknown as typeof OffscreenCanvas;
  return { picture, texture, release };
}

test('Inspect uses the selected Keel, its actual fittings and only its equipped mark', (t) => {
  const { picture, texture, release } = surface(t);
  const seen: Registry[] = [];
  const ship = new Inspection().camera('ship', 0, 16 / 9, true);
  t.mock.method(Keel, 'inspect', (camera: typeof ship, target: GPUTexture, registry: Registry) => {
    assert.equal(target, texture);
    assert.deepEqual(camera.eye, ship.eye);
    assert.equal(camera.hfov, ship.hfov);
    seen.push(registry);
  });
  const profiles: CommanderDisplay[] = [
    { ...commander, union },
    { ...commander, union: { ...union, outfit: true, insignia: false } },
    { alias: 'Cal', foundry: 'Dorset', vessel: 'First Light', livery: -1, modules: 0, union: null },
    commander,
  ];
  for (const profile of profiles) assert.equal(sightVessel(device, 'rgba8unorm', profile), picture);
  assert.deepEqual(
    seen,
    profiles.map(({ vessel, livery, modules, foundry }, index) => ({
      intro: { vessel, livery, modules },
      pledge: foundry,
      unionSigil: index === 0 ? union.sigil : null,
    })),
  );
  assert.equal(release.mock.callCount(), 4);
});

test('Inspect skips an unnamed vessel and releases the surface even if drawing fails', (t) => {
  const { release } = surface(t);
  t.mock.method(Keel, 'inspect', () => {
    throw new Error('Device lost');
  });
  assert.equal(sightVessel(device, 'rgba8unorm', { ...commander, vessel: '' }), undefined);
  assert.equal(release.mock.callCount(), 0);
  assert.throws(() => sightVessel(device, 'rgba8unorm', commander), /Device lost/);
  assert.equal(release.mock.callCount(), 1);
});
