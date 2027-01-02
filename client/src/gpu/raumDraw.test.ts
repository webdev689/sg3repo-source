import type { CourtPulse } from '../platform/courtPulse.ts';
import { fitFleet, preserveFleetPlates } from './courtFleet.ts';
import { drive } from './raumWake.ts';
import { CARD_LIMIT } from './raumCards.ts';
import { airLane, inbound, incoming, reliefSlots } from './courtFlights.ts';
import { movingSurfaces } from './courtIndustry.ts';
import { hoistPanther } from './courtMotorPool.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gunzipSync, gzipSync } from 'node:zlib';
import { ART, artAt } from '../platform/art.ts';
import { courtUniforms } from './courtWeather.ts';
import { courtFrustum } from './courtFigures.ts';
import { courierName, localPoint, shipName, shuttleName, type City, type Lamp } from './raumData.ts';
import { carrierAtlas, courtLights, raumDraw } from './raumDraw.ts';
import { approach, diff, lens, type Pose, type V, type View } from './raumPath.ts';
import { CLOUDS } from './raumShaders.ts';

const materials = { width: 1024, height: 1280 } as GPUTexture;
const atlas = () => ({ width: 1024, height: 512, data: new Uint8ClampedArray(1024 * 512 * 4) }) as ImageData;

test('Service Keels retain the yard finish in the two vacated noise rows, clear of contact shadows and registry paint', () => {
  const cards = { size: CARD_LIMIT * 6 * 48 } as GPUBuffer;
  const copies: unknown[][] = [];
  const record = (...args: unknown[]) => copies.push(args);
  const bake = { copyTextureToBuffer: record, copyBufferToTexture: record };
  preserveFleetPlates(bake, materials, cards);
  const layout = { buffer: cards, bytesPerRow: 4096 };
  const row = (y: number) => ({ texture: materials, origin: [0, y] });
  const size = [1024, 256];
  assert.deepEqual(copies, [
    [row(768), layout, size],
    [layout, row(0), size],
    [row(1024), layout, size],
    [layout, row(256), size],
  ]);
});

test('Both carrier shots use the same fitted sheet, replacing only the carrier region on a registry change', () => {
  const uploads: unknown[] = [];
  const queue = {
    writeTexture(target: unknown, pixels: unknown, layout: unknown, size: unknown) {
      assert.deepEqual(target, { texture: materials, origin: [0, 768] });
      assert.deepEqual(layout, { bytesPerRow: 4096 });
      assert.deepEqual(size, { width: 1024, height: 512 });
      uploads.push(pixels);
    },
  };
  const rebakes: number[] = [];
  const fit = carrierAtlas(queue, materials, (sheet) => {
    assert.equal(sheet, materials);
    rebakes.push(uploads.length);
  });
  const commissioned = atlas();
  const pledged = atlas();
  for (const time of [3, 8, 12, 18]) {
    assert.ok(approach(time).hull);
    fit(commissioned);
  }
  fit(pledged);
  fit(pledged);
  fit(commissioned);
  assert.deepEqual(rebakes, [1, 2, 3]);
  assert.equal(uploads.length, 3);
  assert.equal(uploads[0], commissioned.data);
  assert.equal(uploads[1], pledged.data);
  assert.equal(uploads[2], commissioned.data);
});

test('An incompatible atlas cannot overwrite the city materials and a failed upload can retry', () => {
  const sheet = atlas();
  let attempts = 0;
  const queue = {
    writeTexture() {
      if (++attempts === 1) throw Error('Failed upload');
    },
  };
  let rebakes = 0;
  const rebake = () => rebakes++;
  const fit = carrierAtlas(queue, materials, rebake);
  assert.throws(() => fit({ ...sheet, height: 1024 }), /does not fit/);
  assert.throws(() => carrierAtlas(queue, { width: 1024, height: 1024 } as GPUTexture, rebake)(sheet), /does not fit/);
  assert.throws(() => fit(sheet), /Failed upload/);
  fit(sheet);
  fit(sheet);
  assert.equal(attempts, 2);
  assert.equal(rebakes, 1);
});

test('the sixteen nearest lamps are given in order, one on a ship only where the ship is, and the furthest fade', () => {
  const lamps: City['lights'] = Array.from({ length: 91 }, (_unused, index) => [
    [index % 7, 1, index % 11],
    (index % 5) + 1,
    [index / 100, 0, 1],
    0.6,
    index % 4 === 0 ? 'ship' : null,
  ]);
  const update = courtLights(lamps);
  const camera = lens([0, 1.6, 30], 0, 0, 0, 1);
  const poses = new Map<string, Pose>();
  for (const distance of [-4, 0, 7, 8, 22]) {
    if (distance === 0) poses.clear();
    else poses.set('ship', [distance, 0, 1, 0.44, 0, 0]);
    const actual = new Float32Array(152);
    update(actual, poses, camera);
    const nearest = lamps
      .flatMap(([source, radius, colour, gain, id]) => {
        const point = localPoint(poses, source, id);
        if (!point) return [];
        const far = Math.hypot(point[0], point[1] - 1.6, point[2] - 30) - radius;
        return [{ point, radius, colour, gain, far }];
      })
      .sort((a, b) => a.far - b.far);
    const cut = nearest[16]!.far;
    const expected = nearest.slice(0, 16).flatMap(({ point, radius, colour, gain, far }) => {
      const share = Math.min(1, 3 * (1 - far / cut));
      return [...point, 1 / (radius * radius), ...colour.map((value) => value * gain * 2.14 * share), 1];
    });
    const near = (a: number, b: number) => Math.abs(a - b) < 1e-5;
    assert.ok(expected.every((value, i) => near(actual[20 + i]!, value)));
    assert.equal(actual[148], 0);
  }
});

/** What part of its light each lamp gives to a view. */
function lit(lamps: readonly V[]) {
  const params = new Float32Array(152);
  const update = courtLights(lamps.map((point): Lamp => [point, 3.6, [1, 1, 1], 1 / 2.14, null]));
  return (view: View) => {
    params.fill(0);
    update(params, new Map(), view);
    const given = new Map<string, number>();
    for (let i = 20; i < 148; i += 8) if (params[i + 3]) given.set(params.subarray(i, i + 3).join(), params[i + 4]!);
    return lamps.map((point) => given.get(new Float32Array(point).join()) ?? 0);
  };
}

test('a lamp behind the eye leaves its place to one in view', () => {
  const [behind, ahead] = [5, -12].map((z) => Array.from({ length: 16 }, (_unused, i): V => [i / 4 - 2, 3, z]));
  assert.deepEqual(lit([...behind!, ...ahead!])(lens([0, 1.6, 0], 0, 0, 0, 1.1)), [
    ...behind!.map(() => 0),
    ...ahead!.map(() => 1),
  ]);
});

test('no lamp in view comes on or goes off at once as the walker moves or turns', () => {
  const street = Array.from({ length: 80 }, (_unused, i): V => [i % 2 ? 4 : -4, 3, 1.7 * i - 80]);
  const light = lit(street);
  // A frame's walk at the walker's pace, then a turn on the spot.
  const walk = Array.from({ length: 500 }, (_unused, i) => lens([0, 1.65, 20 - i * 0.085], 0, 0, 0, 1.1));
  const turn = Array.from({ length: 360 }, (_unused, i) => lens([0, 1.65, 0], (i * Math.PI) / 180, 0, 0, 1.1));
  for (const views of [walk, turn]) {
    let most = 0;
    let came = 0;
    for (let i = 1; i < views.length; i++) {
      const [before, after] = [views[i - 1]!, views[i]!].map(light) as [number[], number[]];
      const seen = courtFrustum(views[i]!, 16 / 9);
      street.forEach((point, lamp) => {
        if (!seen(...point, 0, 0) || Math.hypot(...diff(point, views[i]!.eye)) > 42) return;
        const step = Math.abs(after[lamp]! - before[lamp]!);
        if (step) came++;
        most = Math.max(most, step);
      });
    }
    assert.ok(came > 0);
    assert.ok(most < 0.2, `${most.toFixed(2)} of a lamp's light in one step`);
  }
});

test('a wide lamp overhead still lights the floor that the walker looks down at', () => {
  const street = Array.from({ length: 16 }, (_unused, i): Lamp => [
    [(i % 4) - 1.5, 3, -3 - i],
    3.6,
    [1, 1, 1],
    1,
    null,
  ]);
  const update = courtLights([[[0, 9, 0], 11.3, [1, 1, 1], 1, null], ...street]);
  for (const pitch of [0, -0.9, -1.3]) {
    const params = new Float32Array(152);
    update(params, new Map(), lens([0, 1.65, 0], 0, pitch, 0, 1.1));
    const light = Array.from({ length: 16 }, (_unused, i) => params.subarray(20 + 8 * i, 25 + 8 * i));
    assert.ok(
      light.some(([x, y, z, , red]) => x === 0 && y === 9 && z === 0 && red! > 2),
      `eye at ${pitch}`,
    );
  }
});

test('a reused uniform block drops inactive lamps without clearing commander or weather data', () => {
  const lights = courtLights([[[0, 1, -1], 8, [1, 1, 1], 1, null]]);
  const uniforms = new Float32Array(courtUniforms).fill(7);
  lights(uniforms, new Map(), lens([0, 1, 0], 0, 0, 0, 1));
  assert.equal(uniforms[23], 1 / 64);
  assert.ok(uniforms.slice(28, 148).every((value) => !value));
  lights(uniforms, new Map(), lens([0, 1, 100], 0, 0, 0, 1));
  assert.ok(uniforms.slice(20, 148).every((value) => !value));
  assert.ok(uniforms.slice(148).every((value) => value === 7));
});

test('only moving banner, press and hoist triangles cast into the local map at their original offsets', () => {
  const triangles = (...ids: number[]) => {
    const mesh = new Float32Array(ids.length * 36);
    ids.forEach((id, index) => (mesh[index * 36 + 11] = id));
    return mesh;
  };
  assert.deepEqual(movingSurfaces([triangles(40, 45, 45), triangles(50, 41, 51, 47)], 30), [
    { first: 33, count: 9 },
    { first: 45, count: 3 },
  ]);
});

interface Drawn {
  readonly entry: string;
  readonly vertices: number;
  readonly instances: number;
}
interface Pass {
  readonly depth: GPURenderPassDepthStencilAttachment | undefined;
  readonly timed: boolean;
  readonly bound: unknown[];
  readonly draws: Drawn[];
}
interface Plaques {
  words: string[];
  cleared: number;
  engrave?: (names: readonly string[]) => void;
}

/** The passes a frame of Sol Court makes of the GPU at `t`, its art one wall, a lantern beside the view and plain
 * sheets. What it writes to the GPU's buffers goes into `sent`. */
async function court(sent: Float32Array[] = [], plaques?: Plaques) {
  const { fetch: real } = globalThis;
  const wall = new Float32Array(36);
  wall.set([-3, 0, -9], 0);
  wall.set([3, 0, -9], 12);
  wall.set([0, 4, -9], 24);
  const names = ['glyph', 'fern.', 'mallow.', 'trailing.'].flatMap((kind) => [0, 1, 2, 3].map((i) => `${kind}${i}`));
  const slots = Object.fromEntries(names.map((name) => [name, [2, 2, 128, 128]]));
  for (let i = 0; i < 4; i++) slots['copper.' + i] = [813 + i * 216, 1314, 212, 192];
  const text = Buffer.from(
    JSON.stringify({
      parts: [
        ...(plaques ? [{ id: 'Sol memorial', first: 3, count: 0, track: [], min: [-3, 0, -3], max: [3, 4, 3] }] : []),
        { id: 'Wall', first: 0, count: 3, track: [], min: [-40, 0, -9], max: [40, 4, -9] },
        { id: 'Lantern', first: 3, count: 0, track: [], min: [5.8, 2, -3.2], max: [6.2, 2.4, -2.8] },
      ],
      lights: [[[6, 2, -3], 4, [1, 1, 1], 1, 'Lantern']],
      tex: slots,
      ...{ glows: [[[0, 3, -8], 1, [1, 1, 1], 1, null]], flora: [], movers: [], blocks: [], people: [] },
      cutData: { clips: [], periods: {}, aliases: {}, once: [], samples: '', poses: '' },
    }),
  );
  const head = Buffer.alloc(4 + Math.ceil(text.length / 4) * 4);
  head.writeUInt32LE(text.length);
  text.copy(head, 4);
  const scene = gzipSync(Buffer.concat([head, Buffer.from(wall.buffer)]));
  const sheet = (width: number, height: number) => ({ width, height, close: () => undefined });
  const pen = new Proxy(
    {},
    {
      get: (_pen, name) => (value: unknown, _top: number, width: number, height: number) => {
        if (plaques && name === 'fillText' && typeof value === 'string') plaques.words.push(value);
        if (plaques && name === 'clearRect' && width === 504 && height === 52) plaques.cleared++;
        return name === 'measureText' ? { width: 90 } : { data: [] };
      },
    },
  );
  Object.assign(globalThis, {
    fetch: (url: string) => Promise.resolve(new Response(url === artAt('raum/scene') ? scene : url)),
    createImageBitmap: (blob: Blob) =>
      blob.text().then((url) => (url === artAt('raum/copper') ? sheet(424, 384) : sheet(2048, 2048))),
    OffscreenCanvas: class {
      getContext = () => pen;
      transferToImageBitmap = () => sheet(2048, 2048);
    },
  });
  const passes: Pass[] = [];
  const texture = ({ size, ...rest }: { size: number[]; sampleCount?: number }) => {
    const made = { width: size[0], height: size[1], depthOrArrayLayers: size[2] ?? 1, mipLevelCount: 1, ...rest };
    return { ...made, createView: () => made, destroy: () => undefined };
  };
  const device = {
    createShaderModule: () => ({}),
    createRenderPipelineAsync: (desc: GPURenderPipelineDescriptor) =>
      Promise.resolve({ desc, getBindGroupLayout: () => ({}) }),
    createTexture: texture,
    createBuffer: () => ({}),
    createSampler: () => ({}),
    createBindGroup: ({ entries }: { entries: { resource: unknown }[] }) => entries.map(({ resource }) => resource),
    queue: new Proxy(
      {},
      {
        get: (_queue, act) => (_buffer: unknown, _offset: unknown, data: Float32Array) =>
          void (act === 'writeBuffer' && sent.push(data)),
      },
    ),
    createCommandEncoder: () => ({
      copyTextureToTexture: () => undefined,
      finish: () => undefined,
      beginRenderPass({ depthStencilAttachment: depth, timestampWrites }: GPURenderPassDescriptor) {
        const pass: Pass = { depth, timed: !!timestampWrites, bound: [], draws: [] };
        passes.push(pass);
        let entry = '';
        return {
          setPipeline: ({ desc }: { desc: GPURenderPipelineDescriptor }) => {
            const blend = [...(desc.fragment?.targets ?? [])][0]?.blend;
            entry = (desc.fragment?.entryPoint ?? desc.vertex.entryPoint!) + (blend ? ' blended' : '');
          },
          setBindGroup: (_group: number, bound: unknown[]) => void pass.bound.splice(0, pass.bound.length, ...bound),
          setVertexBuffer: () => undefined,
          draw: (vertices: number, instances = 1) => pass.draws.push({ entry, vertices, instances }),
          end: () => undefined,
        };
      },
    }),
  } as unknown as GPUDevice;
  try {
    const { draw, city, engrave } = await raumDraw(device, () => ({ querySet: {} as GPUQuerySet }));
    if (plaques) plaques.engrave = engrave;
    const screen = texture({ size: [768, 432] }) as unknown as GPUTexture;
    return (t: number, pulse?: CourtPulse, steady = false) => {
      if (pulse) city.pulse = pulse;
      else delete city.pulse;
      passes.length = 0;
      draw(screen, t, lens([0, 1.6, 0], 0, 0, 0, 1.1), -1, steady, '', pulse?.night ?? 0);
      return [...passes];
    };
  } finally {
    globalThis.fetch = real;
  }
}

test('Sol Court draws its city, then the sky past it, then what blends over both, and times every pass', async () => {
  const frame = await court();
  const passes = frame(70);
  assert.equal(passes.length, 3, 'the shadows of people, the court, the screen');
  assert.ok(passes.every(({ timed }) => timed));
  const order = passes[1]!.draws.map(({ entry }) => entry);
  const sky = order.indexOf('backdrop');
  assert.ok(sky > 0 && sky < order.length - 1);
  assert.ok(order.slice(0, sky).every((entry) => entry === 'colour'));
  assert.ok(order.slice(sky + 1).every((entry) => entry === 'colour blended'));
});

test("Sol Court keeps its scene's depth only while the way down through the clouds reads it", async () => {
  const frame = await court();
  const [from, until] = CLOUDS;
  for (const [t, kept] of [
    [from, false],
    [from + 0.01, true],
    [30, true],
    [until - 0.01, true],
    [until, false],
    [70, false],
  ] as const) {
    const [scene, screen] = frame(t).slice(-2) as [Pass, Pass];
    assert.equal(scene.depth!.depthStoreOp, kept ? 'store' : 'discard', `at ${t}`);
    const read = screen.bound.at(-1) as GPUTexture;
    assert.equal(read.sampleCount, 4);
    assert.equal(read === scene.depth!.view, kept, `at ${t}`);
    assert.equal(read.width, kept ? 768 : 1);
  }
});

test('a lamp lights what is in view though the lantern it hangs on is out of it', async () => {
  const sent: Float32Array[] = [];
  (await court(sent))(70);
  const [view] = sent.filter(({ length }) => length === courtUniforms);
  const lamps = Array.from({ length: 16 }, (_unused, i) => view!.subarray(20 + 8 * i, 23 + 8 * i).join());
  assert.ok(lamps.includes('6,2,-3'));
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage)
  test('The staged carrier is the commissioned Keel mesh and exclusively samples its fitted atlas', () => {
    const scene = gunzipSync(readFileSync(join(stage, ART['raum/scene'][0])));
    const length = scene.readUInt32LE();
    const city = JSON.parse(scene.toString('utf8', 4, 4 + length)) as City;
    const { parts } = city;
    const start = 4 + Math.ceil(length / 4) * 4;
    const carrier = parts.find((part) => part.id === shipName);
    assert.ok(carrier);
    const tiles = readFileSync(join(stage, ART['raum/materials'][0]));
    assert.equal(tiles.readUInt32BE(16), materials.width);
    assert.equal(tiles.readUInt32BE(20), materials.height);
    type Group = { name: string; first: number; count: number; slot: string; tier: number };
    const { groups, atlas } = JSON.parse(readFileSync(join(stage, ART['mission/keel/hull-parts'][0]), 'utf8')) as {
      groups: Group[];
      atlas: { size: number[] };
    };
    assert.deepEqual(atlas.size, [1024, 512]);
    const hull = gunzipSync(readFileSync(join(stage, ART['mission/keel/hull'][0])));
    let index = 0;
    for (const group of groups) {
      if (group.slot !== 'fixed' && group.tier !== 1) continue;
      for (let i = 0; i < group.count; i++, index++) {
        const src = (group.first + i) * 20;
        const dst = start + (carrier.first + index) * 48;
        for (const offset of [0, 4, 8])
          assert.ok(Math.abs(scene.readFloatLE(dst + offset) - hull.readFloatLE(src + offset) * 19.5) < 0.00001);
        const hullU = hull.readUInt16LE(src + 12) / 65535;
        const hullV = hull.readUInt16LE(src + 14) / 65535;
        assert.ok(Math.abs(scene.readFloatLE(dst + 36) - hullU) < 1e-7);
        assert.ok(Math.abs(scene.readFloatLE(dst + 40) - (768 + 512 * hullV) / 1280) < 1e-7);
      }
    }
    assert.equal(index, carrier.count);
    for (const part of parts) {
      for (let i = 0; i < part.count; i++) {
        const material = scene.readFloatLE(start + (part.first + i) * 48 + 44);
        assert.equal(material === 21 || material === 22, part === carrier, part.id);
      }
    }

    // Validate the live ranges against the same staged carrier, before upload.
    const vertices = new Float32Array(scene.buffer, scene.byteOffset + start, (scene.length - start) / 4);
    const chunks: Float32Array[] = [];
    const shuttle = parts.find((part) => part.id === shuttleName);
    assert.ok(shuttle && shuttle.count > 0 && shuttle.first !== carrier.first);
    const original = structuredClone(shuttle);
    const lamps = city.glows.filter((glow) => glow[4] === shuttleName);
    assert.ok(lamps.length > 0);
    const flights = fitFleet(city, vertices, chunks);
    assert.deepEqual(
      parts.find((part) => part.id === shuttleName),
      original,
    );
    assert.deepEqual(
      city.glows.filter((glow) => glow[4] === shuttleName),
      lamps,
    );
    const transfer = flights.find((part) => part.id === incoming);
    assert.ok(transfer?.keelScale);
    assert.equal(transfer.first, carrier.first);
    assert.equal(groups.at(-1)?.name, 'Inlaid lettering');
    assert.equal(transfer.count, carrier.count - groups.at(-1)!.count);
    assert.equal(
      city.movers.some((mover) => /^burn[012]$/.test(mover.name)),
      false,
    );
    for (const side of [-1, 1]) {
      let closest = Infinity;
      for (let j = transfer.first * 12; j < (transfer.first + transfer.count) * 12; j += 12) {
        if (vertices[j + 11] !== 22) continue;
        const k = transfer.keelScale;
        const lit: V = [-vertices[j + 2]! * k, vertices[j + 1]! * k, vertices[j]! * k];
        closest = Math.min(closest, Math.hypot(...diff(drive(side), lit)));
      }
      assert.ok(closest < 0.25, 'Transfer jets must reach the illuminated nozzles');
    }
    const traffic = parts.filter((part) => part.keelScale);
    assert.equal(traffic.length, 21);
    for (const escort of reliefSlots.slice(1)) {
      const jets = (id: string) => city.glows.filter((glow) => glow[4] === id).map((glow) => glow[0]);
      assert.equal(jets(escort.id).length, 2);
      assert.deepEqual(jets(escort.id), jets(escort.lane));
      assert.equal(localPoint(new Map(), jets(escort.id)[0]!, escort.id), null);
    }
    assert.ok(traffic.some((part) => part.id === courierName));
    const tug = traffic.find((part) => part.id === 'High market / Pier tug');
    assert.ok(tug && tug.track.length);
    // The fitted hull stays between the local Dart routes for the full market circuit.
    for (const [, height] of tug.track) {
      assert.ok(height + tug.min[1] > 31);
      assert.ok(height + tug.max[1] < 39);
    }
    assert.equal(new Set(traffic.map((part) => part.first)).size, 1);
    assert.ok(
      traffic.every((part) => part.first === vertices.length / 12 && part.count > 0 && part.count < transfer.count / 5),
    );
    // Every low-detail face has one owner, a normal perpendicular to its
    // final geometry, and an original Keel material.
    const distant = chunks[0]!;
    assert.ok(distant.length / 12 < transfer.count / 9);
    const seen = new Set<string>();
    for (let i = 0; i < distant.length; i += 36) {
      const point = (start: number): V => [distant[start]!, distant[start + 1]!, distant[start + 2]!];
      const points = [point(i), point(i + 12), point(i + 24)];
      const key = points
        .map((vertex) => vertex.join(','))
        .sort()
        .join('|');
      assert.ok(!seen.has(key), 'Coincident plates would fight for depth');
      seen.add(key);
      const normal = point(i + 3);
      assert.ok(Math.abs(Math.hypot(...normal) - 1) < 0.00001);
      for (const end of [points[1]!, points[2]!]) {
        const edge = diff(end, points[0]!);
        const length = Math.hypot(...edge);
        assert.ok(length > 0);
        assert.ok(Math.abs(edge[0] * normal[0] + edge[1] * normal[1] + edge[2] * normal[2]) < length * 0.00001);
      }
      assert.ok(distant[i + 11] === 21 || distant[i + 11] === 22);
    }
    assert.equal(chunks.length, 5);
    assert.equal(flights.filter((part) => part.id.startsWith('Flight / ') && !part.keelScale).length, 4);
    assert.ok(chunks.every((chunk) => chunk.every(Number.isFinite)));
  });
else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });

const dispatch: CourtPulse = {
  clock: 1,
  rain: 0.8,
  night: 0.6,
  wind: 0.45,
  fog: 0.3,
  axis: true,
  refugees: true,
  wounded: true,
  damage: 0.5,
  victory: false,
  alert: true,
  wards: [1, -1, 0.2, 0],
  mourning: false,
  decorated: false,
};
test('Rain is one instanced draw, occluded in the existing city pass, and never tracks the camera in reduced motion', async () => {
  const sent: Float32Array[] = [];
  const frame = await court(sent);
  const storm = frame(70, dispatch);
  assert.equal(storm.length, 3);
  const rain = storm[1]!.draws.filter(({ entry }) => entry === 'falling blended');
  assert.deepEqual(rain, [{ entry: 'falling blended', vertices: 6, instances: 1920 }]);
  assert.equal(storm[1]!.draws.at(-1), rain[0]);
  assert.ok(storm[0]!.draws.some(({ entry }) => entry === 'cutPerson'));
  assert.equal(storm[1]!.depth!.depthStoreOp, 'discard');
  const roof = storm[1]!.bound[1] as GPUTexture;
  assert.equal(roof.width, 384);
  assert.equal(roof.height, 768);
  const lens = sent.find((buffer) => buffer.length === courtUniforms)!;
  assert.deepEqual(lens.slice(-8), new Float32Array([0.8, 0.3, 0.45, 1, 1, -1, 0.2, 0]));
  for (const state of [frame(70, dispatch, true), frame(20, dispatch), frame(70)]) {
    assert.ok(state.every((pass) => pass.draws.every((draw) => draw.entry !== 'falling blended')));
  }
  assert.ok(lens.slice(-8).every((n) => !n));
});

test('Alert forms a flight around the relief Keel, clears on stale data and follows its heading across the loop', () => {
  const part = { first: 0, count: 3, track: [], min: [0, 0, 0] as V, max: [1, 1, 1] as V };
  const lane = airLane([incoming, 'Flight / Dart 16', 'Flight / Dart 31'].map((id) => ({ ...part, id })));
  const seen: number[] = [];
  const track = (id: number, slot: number, pose: Pose, damage: number) => {
    assert.equal(id, slot);
    assert.equal(damage, id ? 0 : 0.5);
    assert.ok(pose[1] > 80);
    seen.push(id);
  };
  lane(dispatch, 64, false, track);
  lane(undefined, 65, false, track);
  lane(dispatch, 70, true, track);
  lane(dispatch, 27, false, track);
  assert.deepEqual(seen, [0, 1, 2]);
  for (let i = 0; i < 52; i++) {
    const a = inbound(i),
      b = inbound(i + 52),
      end = inbound(i + 0.01);
    const movement: V = [end[0] - a[0], end[1] - a[1], end[2] - a[2]];
    assert.ok(a.slice(0, 3).every((x, j) => Math.abs(x - b[j]!) < 1e-6));
    const ahead: V = [-Math.sin(a[3]) * Math.cos(a[4]), Math.sin(a[4]), -Math.cos(a[3]) * Math.cos(a[4])];
    assert.ok(movement.reduce((n, x, j) => n + x * ahead[j]!, 0) > 0.999 * Math.hypot(...movement));
  }
});

test('The hoist keeps the original UVs, turret and barrel together on the bench and wheels on the cradles', () => {
  const part = { vertices: new Float32Array([0, 0, 0, 1, 0.5, 0.3, 0.6, 0.8]), texture: {} as OffscreenCanvas };
  const city = { parts: [] } as unknown as City;
  const mesh = hoistPanther(
    city,
    { hull: part, fl: part, fr: part, rl: part, rr: part, turret: part, barrel: part },
    55,
  );
  assert.equal(city.parts[0]!.first, 55);
  assert.equal(city.parts[0]!.count, 7);
  for (let i = 0; i < 7; i++) {
    assert.deepEqual(mesh.slice(i * 12 + 6, i * 12 + 11), part.vertices.slice(3, 8));
    assert.equal(mesh[i * 12 + 11], 47);
    assert.ok(Math.abs(mesh[i * 12 + 1]! - (i < 5 ? 2.26 : -1.16)) < 0.001);
  }
});

test('the eight terminals never write an empty roll call as a slogan, including after a commander swap', async () => {
  const plates: Plaques = { words: [], cleared: 0 };
  await court([], plates);
  assert.equal(plates.cleared, 3, 'each shared plate is engraved once on the original atlas');
  assert.ok(!plates.words.some((text) => /we remember|the fallen|remembrance/i.test(text)));
  const { engrave } = plates;
  assert.ok(engrave);
  plates.words = [];
  engrave(['Moreno', 'Kast', 'Toll', 'Mara']);
  assert.deepEqual([...new Set(plates.words)], ['MORENO', 'KAST', 'TOLL']);
  assert.equal(plates.cleared, 6);
  plates.words = [];
  engrave(['Moreno', 'Kast', 'Toll']);
  assert.equal(plates.cleared, 6, 'the same roster never rebakes the atlas');
  engrave(['Moreno']);
  assert.equal(plates.cleared, 8, 'only the two old names are erased');
  engrave([]);
  assert.equal(plates.cleared, 9);
  assert.deepEqual(plates.words, [], 'empty rows contain no text');
});
