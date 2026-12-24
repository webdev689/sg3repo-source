import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadFirearms, pages } from '../arms/firearmAtlas.ts';
import type { G, Picture, Point } from '../render/g.ts';
import type { Run } from '../run.ts';
import { drawRack } from './locker.ts';
import { weaponClass } from '../../platform/armory.ts';

globalThis.OffscreenCanvas = class {
  width: number;
  height: number;
  constructor(w: number, h: number) {
    this.width = w;
    this.height = h;
  }
  readonly getContext = (kind: string) => {
    assert.equal(kind, '2d');
    return {
      fillRect() {},
      fillText() {},
      drawImage() {},
      createLinearGradient: () => ({ addColorStop() {} }),
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData() {},
    };
  };
} as unknown as typeof OffscreenCanvas;

type Rack = NonNullable<Run['rack']>;
// One complete room deal, including the selected optic on each gun.
const stock = [
  ['Jovian', 'Horizon', 1],
  ['Dorset', 'Sentry', 0],
  ['Crimson', 'Sanguine', 2],
  ['Saturnian', 'Thresher', 0],
  ['Dorset', 'Longwatch', 0],
  ['Crimson', 'Rouge', 1],
  ['Jovian', 'Warden', 0],
  ['Saturnian', 'Sickle', 2],
  ['Crimson', 'Carmine', 0],
  ['Jovian', 'Undertow', 0],
] as const;
const slots: Rack['slots'] = stock.map(([foundry, weapon, sight], i) => ({
  foundry,
  weapon,
  sight,
  variant: i,
  x: i % 2 ? 2.92 : -2.92,
  z: 298.2 - Math.floor(i / 2) * 2,
}));

function frame(changes: Partial<Rack>, frags = 0, live = false) {
  const rack: Rack = { broken: -1, supply: { x: -1.65, z: 304 }, near: -1, taken: -1, slots, ...changes };
  const batches = new Map<string, string>();
  const shells: number[] = [];
  const views: string[] = [];
  const solids: number[][] = [];
  const photos = new Set<Picture>();
  const guns: Point[][] = [];
  const shadows: Point[][] = [];
  const lights: number[][] = [];
  const g: G = {
    cam: { x: 0, y: 1.61, z: 300, yaw: 0, pitch: 0 },
    cache(key, draw, revision = '') {
      batches.set(key, revision);
      draw();
    },
    box(x, y, z, w, h, d) {
      solids.push([x, y, z, w, h, d]);
    },
    glow(x, y, z, r, _color, intensity = 1) {
      lights.push([x, y, z, r, intensity]);
    },
    tile(image, p, q, r, s) {
      if (photos.has(image)) guns.push([p, q, r, s]);
      else if (image.width === 128 && image.height === 56) shadows.push([p, q, r, s]);
    },
    begin() {},
    end() {},
    model() {},
    dirty() {},
    light() {},
    tri() {},
    quad() {},
    sprite() {},
    cast() {},
    contact() {},
    rod() {},
    project() {
      throw Error('unexpected projection');
    },
  };
  const art = {
    mountedIcon(name: string, sight: number) {
      views.push(name + '/' + sight);
      const picture = new OffscreenCanvas(128, 56);
      photos.add(picture);
      return picture;
    },
    storedFrag(_g: G, x: number, y: number, z: number) {
      shells.push(x, y, z);
    },
  };
  drawRack(g, art, rack, { frags, t: 5, frag: live ? ({ age: 0.35 } as Run['frag']) : null }, false);
  assert.ok([...solids, ...lights].flat().every(Number.isFinite));
  return { batches, views, shells, guns, shadows, solids, lights };
}

test('the sealed passage cannot give away stock, even with a prefetched rack', () => {
  const unopened = frame({});
  assert.ok(unopened.batches.has('rack/seal'));
  assert.equal(unopened.shells.length, 3);
  assert.equal(unopened.batches.has('rack/lockers'), false);
  assert.deepEqual(unopened.views, []);
  assert.equal(frame({}, 1).shells.length, 0);
  assert.equal(frame({}, 0, true).shells.length, 0);
});

test('each rack side holds its own optic and faces the aisle, and issuing removes only that gun', () => {
  const opened = frame({ broken: 2 });
  assert.deepEqual(
    opened.views,
    slots.map((b) => b.weapon + '/' + b.sight),
  );
  assert.deepEqual(
    slots.map((b) => weaponClass(b.variant)),
    ['rifle', 'rifle', 'lmg', 'lmg', 'sniper', 'sniper', 'shotgun', 'shotgun', 'handgun', 'handgun'],
  );
  assert.equal(opened.guns.length, 10);
  assert.equal(opened.shadows.length, 10);
  assert.equal(opened.shells.length, 0);
  for (const [i, b] of slots.entries()) {
    const [p, q, r, t] = opened.guns[i]!;
    assert.ok(p && q && r && t);
    assert.equal(p[0], q[0]);
    assert.equal(r[0], t[0]);
    assert.equal((p[2] + q[2]) / 2, b.z);
    assert.equal(Math.sign(q[2] - p[2]), Math.sign(b.x));
    assert.ok(p[1] > r[1]);
    assert.ok(Math.abs((p[1] + r[1]) / 2 - 1.66) < 1e-6);
    const span = (b.variant >= 8 ? 0.986 : 1.655) * 0.89;
    for (const [a, , c] of [opened.guns[i]!, opened.shadows[i]!]) {
      assert.ok(a && c);
      assert.ok(Math.abs(Math.abs(a[2] - c[2]) - span) < 1e-6);
      assert.ok(Math.abs(a[1] - c[1] - (span * 56) / 128) < 1e-6);
    }
  }
  const selected = frame({ broken: 2, near: 1 });
  assert.ok(selected.lights.length > opened.lights.length);
  assert.equal(selected.batches.get('rack/lockers'), opened.batches.get('rack/lockers'));
  const issued = frame({ broken: 2, taken: 1 });
  assert.deepEqual(
    issued.views,
    opened.views.filter((_, i) => i !== 1),
  );
  assert.notEqual(issued.batches.get('rack/lockers'), opened.batches.get('rack/lockers'));
});

test('a swap highlights the room-selected mount and returns the previous kit to its own wall', () => {
  const issued = frame({ broken: 2, taken: 0 });
  const empty = frame({ broken: 2, taken: 0, near: 0 });
  assert.deepEqual(empty.lights, issued.lights);
  assert.deepEqual(empty.views, issued.views);
  const preview = frame({ broken: 2, taken: 0, near: 9 });
  assert.deepEqual(preview.batches, issued.batches);
  assert.deepEqual(preview.views, issued.views);
  assert.equal(preview.lights.length, issued.lights.length + 2);
  assert.equal(preview.guns.at(-1)![0]![0], slots[9]!.x + 0.036);
  const swapped = frame({ broken: 2, taken: 9, near: 0 });
  assert.notEqual(swapped.batches.get('rack/lockers'), issued.batches.get('rack/lockers'));
  assert.deepEqual(
    swapped.views,
    slots.slice(0, 9).map((bay) => bay.weapon + '/' + bay.sight),
  );
  assert.equal(swapped.guns[0]![0]![0], slots[0]!.x - 0.036);
  assert.equal(swapped.shadows.length, 9);
  assert.deepEqual(frame({ broken: 2, taken: 0 }).guns, issued.guns);
});

test('blast debris is driven by the room clock and settles into the same cached geometry after restore', () => {
  const burst = frame({ broken: 0.21 });
  assert.deepEqual(burst.solids, frame({ broken: 0.21 }).solids);
  assert.ok(burst.batches.has('rack/torn'));
  assert.equal(burst.batches.has('rack/seal'), false);
  assert.equal(burst.batches.has('rack/debris'), false);
  const settled = frame({ broken: 3 });
  assert.ok(settled.batches.has('rack/debris'));
  assert.deepEqual(settled.solids, frame({ broken: 60 }).solids);
});

test('a fresh deal updates the wall and switching optics changes just the mounted picture', () => {
  const first = frame({ broken: 2 });
  const optic = frame({ broken: 2, slots: [{ ...slots[0]!, sight: 0 }, ...slots.slice(1)] });
  assert.equal(optic.batches.get('rack/lockers'), first.batches.get('rack/lockers'));
  assert.equal(optic.views[0], 'Horizon/0');
  const second = frame({
    broken: 2,
    slots: [{ ...slots[0]!, foundry: 'Crimson', weapon: 'Claret' }, ...slots.slice(1)],
  });
  assert.notEqual(second.batches.get('rack/lockers'), first.batches.get('rack/lockers'));
  assert.equal(second.views[0], 'Claret/1');
});

test('approaching a swap leaves the equipped first-person view loaded', async (context) => {
  const oldFetch = globalThis.fetch;
  const oldBitmap = globalThis.createImageBitmap;
  context.after(() => {
    globalThis.fetch = oldFetch;
    globalThis.createImageBitmap = oldBitmap;
  });
  // Put the two rifles on different atlas pages so an unwanted preload evicts the first.
  const clip = { ms: [1], cells: [] };
  const view = (id: number) => ({
    icon: '',
    held: [id],
    fire: { ...clip, frames: [] },
    rest: clip,
    aim: clip,
    reload: clip,
  });
  const atlas = { at: [[0], [1]], atlases: ['', ''], views: { Horizon1: view(0), Sentry: view(1) } };
  globalThis.fetch = () => Promise.resolve(Response.json(atlas));
  globalThis.createImageBitmap = (() => Promise.resolve({ close() {} })) as unknown as typeof createImageBitmap;
  await loadFirearms();
  frame({ broken: 2, near: 0 });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual([...pages.keys()], [0]);
  frame({ broken: 2, taken: 0, near: 1 });
  assert.deepEqual([...pages.keys()], [0]);
});
