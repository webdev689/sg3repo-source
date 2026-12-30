import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ART, artAt } from '../../platform/art.ts';
import { BRIDGE_Z } from '../../platform/vessel.ts';
import { joinedDeck } from './frame.ts';
import { gpuRenderer } from './renderer.ts';

// Capture the actual renderer's depth pass without a browser, including the map pane, pigment and orbit it sends.
test('the joined deck draws the passage, restored bridge and open sky in one pass, leaving the hull alone', async (t) => {
  const mesh = artAt('mission/keel/bridge');
  const bytes = ART['mission/keel/bridge'][2];
  const files: string[] = [];
  t.mock.method(globalThis, 'fetch', (url: string) => {
    files.push(url);
    return Promise.resolve(new Response(new Uint8Array(url === mesh ? bytes : 1)));
  });
  const original = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap');
  Object.defineProperty(globalThis, 'createImageBitmap', {
    configurable: true,
    value: () => Promise.resolve({ width: 1, height: 1, close() {} }),
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'createImageBitmap', original);
    else Reflect.deleteProperty(globalThis, 'createImageBitmap');
  });
  const draws: number[] = [];
  const beams: number[] = [];
  const counted: number[] = [];
  const frames: Float32Array[] = [];
  let uploads = 0;
  const pass = {
    setPipeline() {},
    setVertexBuffer() {},
    setBindGroup() {},
    end() {},
    beginOcclusionQuery(index: number) {
      counted.push(index);
    },
    endOcclusionQuery() {},
    draw(count: number, instances = 1) {
      if (count === 4) beams.push(instances);
      draws.push(count);
    },
  };
  const device = {
    createShaderModule() {},
    createSampler() {},
    createQuerySet() {},
    createBindGroup() {},
    createRenderPipelineAsync: () => Promise.resolve({ getBindGroupLayout() {} }),
    createTexture: () => ({ width: 1, height: 1, createView() {}, destroy() {} }),
    createBuffer: ({ size }: { size: number }) => ({
      size,
      // As counts the GPU gives back: the first drawn shows some of itself, the rest none.
      getMappedRange: () => {
        const bytes = new Uint8Array(size);
        bytes[0] = 5;
        return bytes.buffer;
      },
      mapAsync: () => Promise.resolve(),
      unmap() {},
    }),
    createCommandEncoder: () => ({
      beginRenderPass: ({ depthStencilAttachment }: GPURenderPassDescriptor) =>
        depthStencilAttachment ? pass : { ...pass, draw() {} },
      resolveQuerySet() {},
      copyBufferToBuffer() {},
      finish() {},
    }),
    queue: {
      copyExternalImageToTexture() {},
      submit() {},
      writeTexture() {},
      writeBuffer(_buffer: GPUBuffer, _offset: number, data: Float32Array) {
        if (data.length === 104) frames.push(data.slice());
        if (data.length > 104) uploads++;
      },
    },
  } as unknown as GPUDevice;
  const paint = [0.25, 0.32, 0.33];
  const { draw, neighbours } = await gpuRenderer(device, 'bgra8unorm', { x: 12, y: 8, w: 432, h: 192 });
  const passage = { name: 'Bulkhead', zone: 'passage', slot: 'fixed', tier: 0, first: 0, count: 9 };
  const scene = joinedDeck({
    ext: false,
    paint,
    atlas: { tiles: {} },
    buffer: new ArrayBuffer(20 * 12),
    texture: { width: 1, height: 1, data: new Uint8ClampedArray(4) } as ImageData,
    groups: [{ ...passage, zone: 'command', first: 9, count: 3 }, passage],
    blocks: [{ z: -5.78 }, { z: -5.126 }],
  });
  assert.deepEqual(scene.blocks, [{ z: -5.126 }]);
  const cam = { eye: [0, 1.61, -6.15] as const, yaw: Math.PI, pitch: 0, hfov: 95 };
  const target = { width: 768, height: 432, createView() {} } as unknown as GPUTexture;
  for (const planet of ['Raum', 'Nacre', 'Unknown']) {
    draws.length = 0;
    draw(scene, { ...cam, orbit: { planet, time: 7 } }, {}, target);
    assert.deepEqual(draws, [9, bytes / 48, 3]);
  }
  draws.length = 0;
  const mate = { id: '7', x: 0, z: -9, portrait: {} as OffscreenCanvas, revision: 1 };
  draw(scene, { ...cam, orbit: { planet: 'Raum', time: 7 } }, {}, target, [mate]);
  assert.deepEqual(draws, [9, bytes / 48, 3, 12], 'one aboard stands in the deck’s own pass, walls and all');
  const lift = { ...passage, name: 'Parked', zone: 'bay' as const, slot: 'fixed' as const, count: 30 };
  const parked = { ...scene, groups: [lift] };
  draws.length = 0;
  draw(scene, { ...cam, orbit: { planet: 'Raum', time: 7 } }, {}, target, [], [], parked);
  assert.deepEqual(draws, [9, 30, bytes / 48, 3], 'the hangar’s vehicles are drawn with the deck they stand on');
  draws.length = 0;
  draw({ ...scene, ext: true }, cam, {}, target, [mate]);
  assert.deepEqual(draws, [9], 'and none on the hull');
  const ship = { heading: 0, vessel: 'Rook', livery: 0, modules: 0, pledge: null };
  const ships = [
    { ...ship, id: 'near', at: [30, 5, -40] as const },
    { ...ship, id: 'far', at: [-90, 9, -90] as const },
  ];
  const painted: string[] = [];
  let now = 0;
  const sky = () => {
    now += 17;
    const paint = ({ id }: { id: string }) => {
      painted.push(id);
      now += 60;
    };
    neighbours.pictures.sit(ships, paint, 0, () => now);
  };
  sky();
  sky();
  assert.deepEqual(painted, ['near'], 'one picture at a time, the nearest first, with a rest after one that took long');
  for (let frame = 0; frame < 9; frame += 1) sky();
  assert.deepEqual(painted, ['near', 'far'], 'and each once');
  draws.length = 0;
  draw(scene, { ...cam, orbit: { planet: 'Raum', time: 7 } }, {}, target, [mate], ships);
  assert.deepEqual(draws, [9, bytes / 48, 3, 6, 6, 12], 'vessels hang in the sky, behind those aboard');
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual([counted, [...neighbours.seen]], [[0, 1], ['far']], 'the farthest is drawn first');
  const berth = ships[0]!;
  const portrait = neighbours.pictures.of(berth);
  assert.ok(portrait);
  assert.equal(neighbours.pictures.of({ ...berth, at: [38, 6, -51] }), portrait, 'drift reuses the portrait');
  assert.equal(neighbours.pictures.of({ ...berth, vessel: 'Second Watch' }), undefined);
  assert.equal(neighbours.pictures.of({ ...berth, capital: 'Dorset' }), undefined);
  Object.assign(ships[0]!, { livery: 3 });
  assert.equal(neighbours.pictures.of(berth), undefined, 'a queued repaint cannot show the previous livery');
  for (let frame = 0; frame < 4; frame += 1) sky();
  assert.deepEqual(painted, ['near', 'far', 'near'], 'a new livery is a new picture');
  assert.equal(neighbours.pictures.of(berth), portrait, 'reuse the texture once the new fit has been painted');
  assert.deepEqual(files.sort(), [mesh, artAt('mission/keel/bridge-atlas'), artAt('mission/keel/worlds')].sort());
  assert.deepEqual(
    frames.map((frame) => frame[25]),
    [0, 5, -1, 0, 0, 0],
  );
  const first = frames[0]!;
  assert.ok(Math.abs(first[2]! - (cam.eye[2] - BRIDGE_Z)) < 1e-6);
  assert.deepEqual(first.slice(20, 28), Float32Array.of(12, 8, 432, 192, 7, 0, 0, 1));
  assert.deepEqual(first.slice(-4), Float32Array.of(...paint, 0));
  assert.ok(frames[2]!.slice(26, -4).every((value) => value === 0));

  // Sky, the real Axis and its glow, the two nearer ships, then the crew.
  const report = {
    planet: 'Brindle',
    elapsed: 6,
    hour: 480018 + 6 / 3600,
    steady: false,
    present: true,
    firing: true,
    regions: [0, 0, 0, 0, 1],
  };
  const active = { planet: 'Brindle', time: 6, war: report };
  draws.length = 0;
  const before = uploads;
  draw(scene, { ...cam, yaw: 0, orbit: active }, {}, target, [mate], ships);
  assert.deepEqual(draws.slice(0, 2), [bytes / 48, 3]);
  assert.ok(draws[2]! > 4000 && draws[3]! > 100);
  assert.deepEqual(draws.slice(4), [6, 6, 12]);
  assert.equal(uploads, before + 1);
  const frame = frames.at(-1)!;
  assert.ok(frame[76]! > 0 && frame[79] === 1 && frame[83]! > 0);
  assert.deepEqual(frame.slice(92, 100), Float32Array.of(0, 0, 0, 0, 1, 0, 0, 5));
  draw(scene, { ...cam, yaw: 0.1, orbit: active }, {}, target);
  assert.equal(uploads, before + 1, 'looking around does not upload a second mesh for the same pose');
  draws.length = 0;
  draw(scene, { ...cam, orbit: { ...active, war: { ...report, elapsed: 7 } } }, {}, target);
  assert.equal(uploads, before + 1, 'no upload when the player faces the passage');
  assert.deepEqual(draws, [9, bytes / 48, 3]);
  assert.ok(frames.at(-1)![83]! > frame[83]!, 'the wave continues to travel even when unseen');
  const held = { ...report, present: false, firing: false, elapsed: 0, regions: [1, 1, 1, 0, 1] };
  draws.length = 0;
  draw(scene, { ...cam, orbit: { ...active, war: held } }, {}, target);
  assert.deepEqual(draws, [9, bytes / 48, 3]);
  const settled = frames.at(-1)!;
  assert.ok(settled.slice(76, 92).every((value) => value === 0));
  assert.deepEqual(settled.slice(92, 100), Float32Array.of(1, 1, 1, 0, 1, 0, 0, 5));
  draw(scene, { ...cam, orbit: { ...active, time: 1e6, war: held } }, {}, target);
  assert.equal(frames.at(-1)![19], frame[19], 'bounded spin follows the war clock across restarts');
  assert.ok(frame[19]! >= 0 && frame[19]! < Math.PI * 2);
  for (const streaks of [0.1, 0]) {
    const arriving = { planet: 'Brindle', time: 2, skyTime: report.hour * 3600, streaks };
    draw(scene, { ...cam, orbit: arriving }, {}, target);
    assert.equal(frames.at(-1)![19], frame[19], 'same longitude in transit, waiting for a report and in orbit');
    draw(scene, { ...cam, orbit: { ...arriving, skyTime: 0 } }, {}, target);
    assert.equal(frames.at(-1)![19], 0, 'steady arrival');
    assert.equal(frames.at(-1)![24], 0);
  }
  draw(scene, { ...cam, orbit: { ...active, planet: 'Nacre', war: held } }, {}, target);
  assert.ok(
    frames
      .at(-1)!
      .slice(76, 100)
      .every((value) => value === 0),
    'a different ship inherits no land',
  );
  draws.length = 0;
  draw(scene, { ...cam, orbit: { planet: 'Brindle', time: 6 } }, {}, target);
  assert.deepEqual(draws, [9, bytes / 48, 3]);
  assert.ok(
    frames
      .at(-1)!
      .slice(76, 100)
      .every((value) => value === 0),
    'leaving clears all strikes without changing planets',
  );
  draws.length = 0;
  draw({ ...scene, ext: true }, { ...cam, orbit: active }, {}, target);
  assert.deepEqual(draws, [9, 3], 'the scripted exterior is separate from the deck');
  for (const projection of [1, -0.54, 0]) {
    draws.length = 0;
    draw(scene, { ...cam, orbit: { planet: 'Raum', time: 2, projection } }, {}, target);
    assert.deepEqual(draws, [9, bytes / 48, 3, ...(projection ? [4] : [])]);
    assert.equal(frames.at(-1)![3], Math.fround(projection));
  }
  for (const [ext, streaks] of [
    [true, 0],
    [false, 0.5],
  ] as const) {
    draw({ ...scene, ext }, { ...cam, orbit: { planet: 'Raum', time: 2, projection: 1, streaks } }, {}, target);
    assert.equal(frames.at(-1)![3], 0);
  }
  assert.deepEqual(beams, [6, 6], 'one instanced shaft per real port, only while the chart projects');
});
