import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { orbitalView } from '../../gpu/bridge.ts';
import { ORBIT } from '../../gpu/bridgeAxis.ts';
import { BUFFER_USAGE } from '../../gpu/usage.ts';
import { skyAt } from '../../platform/skyCatalog.ts';
import type { G } from '../render/g.ts';
import { fillPicture, orbitPicture, surveyView } from '../render/orbitGlass.ts';
import { renderer } from '../render/renderer.ts';
import { expeditionGround } from './expeditionGround.ts';
import { planExpedition } from './expeditionPlan.ts';
import { provinces } from './provinces.ts';
import { PLANETS } from '../../../../shared/war/galaxy.ts';
import { projection, sunlight, sunPosition } from './shiftBrush.ts';
import { survey } from './missionAt.ts';
import { histories } from './geology.ts';
import { landing } from './landings.ts';
import { groundBelow, transect } from './shiftRelief.ts';
import { sides, wallKit } from './shiftKit.ts';
import { horizon, outside } from './shiftVistas.ts';

// Record placement of the painted strokes. Distinct canvas objects holding the same picture
// would otherwise pass a heading test. No pixel buffer or readback is available to this fixture.
const ink = new WeakMap<object, number>();
const gradient = () => ({ addColorStop() {} });
globalThis.OffscreenCanvas = class {
  width: number;
  height: number;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }
  readonly getContext = () => {
    assert.equal(this.width, 960, 'the station panorama must never be painted on the CPU');
    let mark = 0;
    return {
      createLinearGradient: gradient,
      createRadialGradient: gradient,
      fillRect: (x: number, y: number, w: number, h: number) => {
        mark = Math.imul(mark, 31) + x + 1009 * y + 37 * w + 11 * h;
        ink.set(this, mark);
      },
    };
  };
} as unknown as typeof OffscreenCanvas;

test('every expedition host uses the chart atlas, rings, neighbours and moon bearings from the bridge', () => {
  const board = readFileSync(new URL('../../../../tools/stargrim/conquest-board.tsv', import.meta.url), 'utf8');
  const hosts = board
    .split(/\r?\n/)
    .map((row) => row.split('\t'))
    .filter(([, type]) => type === 'world' || type === 'hub');
  const pictures = new Set<OffscreenCanvas>();
  assert.equal(provinces.length, 31);
  for (const province of provinces) {
    const { id } = province;
    const index = hosts.findIndex((row) => row[2] === id);
    assert.ok(index >= 0, id);
    const sky = skyAt(id)!;
    const data = surveyView(id);
    const bridge = orbitalView(id);
    assert.ok(data.every(Number.isFinite));
    assert.deepEqual(data.slice(25, 24 + bridge.length), bridge.slice(1));
    assert.equal(data[25], index);
    assert.equal(data[26], Number(hosts[index]![12] === 'true'));
    const siblings = sky.planets.filter((body) => body.resolved).length;
    assert.equal(data[27], siblings + sky.moons.length);
    for (const [i, moon] of sky.moons.entries()) {
      const start = 28 + 8 * (siblings + i);
      assert.deepEqual(data.slice(start, start + 4), Float32Array.of(...moon.direction, Math.sin(moon.radius)));
      assert.equal(data[start + 6], -1);
    }
    assert.deepEqual(data.slice(16, 18), Float32Array.of(1, 1));
    assert.ok(data[24]! > 0);
    assert.equal(data[19], Math.fround(data[24]! * ORBIT.spin));
    const plan = planExpedition(3, 1, province);
    const sphere = orbitPicture(id);
    assert.deepEqual([sphere.width, sphere.height], [1536, 768]);
    for (const face of sides) assert.equal(horizon(plan, face), sphere);
    pictures.add(sphere);
  }
  assert.equal(pictures.size, provinces.length);
});

test('the mission hands its chosen world to the glass independently of the layout seed', () => {
  const host = provinces.at(-1)!;
  const { region, shift } = expeditionGround(host, 3, 2);
  assert.equal(region.province, host);
  assert.equal(shift.province, host);
  assert.equal(horizon(shift, 'W'), orbitPicture(host.id));
  assert.notEqual(horizon(shift, 'W'), horizon(planExpedition(3, 2), 'W'));
});

test('surface and mine windows use the wall bearing and keep a separate view for each host', () => {
  const right = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ];
  const frosts = provinces.filter((p) => p.terrain === 'frost').slice(0, 2);
  for (const seed of [1, 2]) {
    const marks = new Set<number>();
    for (const host of frosts) {
      const plan = planExpedition(seed, 1, host);
      for (const [i, side] of sides.entries()) {
        const expected = horizon(plan, side);
        const mark = ink.get(expected);
        assert.ok(mark !== undefined && Number.isFinite(mark));
        marks.add(mark);
        let panes = 0;
        const view: Pick<G, 'tile'> = {
          tile(texture, a, b) {
            panes++;
            assert.equal(texture, expected);
            assert.deepEqual([(b[0] - a[0]) / 6, (b[2] - a[2]) / 6], right[i]);
          },
        };
        outside(wallKit(view as G, 0, 0, side), plan, 0, 3, -2, 6, 4);
        assert.equal(panes, 1);
      }
    }
    assert.equal(marks.size, 8);
  }
});

// Run the mission renderer's own texture cache, first upload and mip passes. Count only draws
// by the station pipeline. A second room and a change of facing must reuse the existing sphere.
test('one station pass per resident host binds the supplied atlas without reading back or copying a canvas', async () => {
  const uniforms: Float32Array[] = [];
  const atlasView = {};
  const atlas = { createView: () => atlasView } as unknown as GPUTexture;
  const target = { width: 768, height: 432, format: 'rgba8unorm', createView() {} } as unknown as GPUTexture;
  const skyLayout = {} as GPUBindGroupLayout;
  const station = { getBindGroupLayout: () => skyLayout };
  let draws = 0,
    bindings = 0;
  const device = {
    createShaderModule() {},
    createSampler() {},
    createBindGroupLayout() {},
    createPipelineLayout() {},
    createRenderPipelineAsync(desc: GPURenderPipelineDescriptor) {
      if (desc.fragment?.entryPoint === 'stationSky') {
        assert.equal(desc.vertex.entryPoint, 'windowVertex');
        return Promise.resolve(station);
      }
      return Promise.resolve({ getBindGroupLayout() {} });
    },
    createBindGroup({ layout, entries }: GPUBindGroupDescriptor) {
      if (layout === skyLayout) {
        const resources = new Map(Array.from(entries, (e) => [e.binding, e.resource] as const));
        assert.equal(resources.get(2), atlasView);
        bindings++;
      }
      return {};
    },
    createTexture({ size, mipLevelCount }: { size: number[]; mipLevelCount: number }) {
      return { width: size[0], height: size[1], depthOrArrayLayers: 1, mipLevelCount, createView() {}, destroy() {} };
    },
    createBuffer({ size, usage, mappedAtCreation }: GPUBufferDescriptor) {
      assert.equal(usage & BUFFER_USAGE.mapRead, 0);
      const bytes = new ArrayBuffer(size);
      return {
        size,
        getMappedRange: () => bytes,
        unmap() {
          if (mappedAtCreation && usage === BUFFER_USAGE.uniform) uniforms.push(new Float32Array(bytes));
        },
        destroy() {},
      };
    },
    createCommandEncoder() {
      return {
        finish() {},
        beginRenderPass() {
          let sky = false;
          return {
            setPipeline(value: unknown) {
              sky = value === station;
            },
            setVertexBuffer() {},
            setViewport() {},
            setBindGroup() {},
            end() {},
            draw(count: number) {
              if (sky) {
                assert.equal(count, 3);
                draws++;
              }
            },
          };
        },
      };
    },
    queue: {
      writeBuffer() {},
      submit() {},
      copyExternalImageToTexture() {
        assert.fail('station sky used canvas upload');
      },
    },
  } as unknown as GPUDevice;
  const g = await renderer(device, () => target, undefined, false, Promise.resolve(atlas));
  const draw = (province: (typeof provinces)[number], yaw: number) => {
    const plan = planExpedition(3, 1, province);
    g.begin({ x: 0, y: 2, z: 0, pitch: 0, yaw, gallery: true }, false);
    for (const face of sides) outside(wallKit(g, 0, 0, face), plan, 0, 2, -4, 6, 4);
    g.end();
  };
  const [a, b] = provinces;
  draw(a, 0);
  draw(a, Math.PI / 2);
  assert.equal(draws, 1);
  draw(b, -Math.PI / 2);
  draw(a, Math.PI);
  assert.equal(draws, 2);
  assert.equal(bindings, 2);
  assert.deepEqual(uniforms, [surveyView(a.id), surveyView(b.id)]);
  g.release();
  assert.throws(
    () => fillPicture(device.queue, orbitPicture(a.id), target, device.createCommandEncoder(), undefined),
    /atlas/i,
  );
});

test('the selected region turns the surface sky without changing the layout', () => {
  const counts = new Set<number>();
  // The chart does not distribute its daytime horizons uniformly around the compass.
  // Check all four poles separately, then compare every real azimuth with its nearest wall.
  for (const [i, side] of sides.entries()) {
    const angle = (i * Math.PI) / 2;
    const centre = projection(side, [Math.sin(angle), 0, -Math.cos(angle)]);
    assert.deepEqual(centre, { x: 480, y: 200, scale: 352 });
  }
  for (const p of provinces)
    for (const at of PLANETS.get(p.id)!.regions) {
      const plan = planExpedition(1, 1, p, at);
      const { sky, night } = sunlight(plan);
      const shown = sides.filter((s) => sunPosition(plan, s));
      assert.equal(shown.length, Number(sky.sun[1] >= -0.047), at);
      if (shown.length) {
        const azimuth = Math.atan2(sky.sun[0], -sky.sun[2]);
        const nearest = Math.round((azimuth * 2) / Math.PI);
        assert.equal(shown[0], sides[(nearest + 4) % 4], at);
        assert.equal(
          sunPosition(plan, shown[0]!)!.x,
          Math.round(480 + 352 * Math.tan(azimuth - (nearest * Math.PI) / 2)),
          at,
        );
      }
      counts.add(night === 0 ? 0 : night === 1 ? 2 : 1);
    }
  assert.equal(counts.size, 3);
  const host = provinces.find((p) => p.id === 'tern')!;
  const day = planExpedition(1, 1, host, 'tern/cold-harbor'),
    night = planExpedition(1, 1, host, 'tern/south-cut');
  assert.equal(sunlight(day).night, 0);
  assert.equal(sunlight(night).night, 1);
  assert.deepEqual(day.rooms, night.rooms);
  assert.notEqual(horizon(day, 'N'), horizon(night, 'N'));
  assert.equal(horizon(day, 'N'), horizon(planExpedition(1, 4, host, day.at), 'N'));
  const mission = survey({ kind: 'expedition', at: night.at, level: 1, day: 20000, won: 0, cause: null });
  assert.ok(mission.kind === 'expedition');
  assert.equal(mission.ground.shift.at, night.at);
});

test('landings have different terrain strokes and retain them across seeds and difficulties', () => {
  for (const host of provinces) {
    const scenes = new Set<number>();
    for (const at of PLANETS.get(host.id)!.regions) {
      const p = planExpedition(1, 1, host, at);
      const frame = horizon(p, 'N');
      const mark = ink.get(frame);
      assert.ok(mark !== undefined);
      assert.ok(!scenes.has(mark), at);
      scenes.add(mark);
      assert.equal(horizon(planExpedition(28, 4, host, at), 'N'), frame);
    }
    const origin = PLANETS.get(host.id)!.regions[0]!;
    assert.equal(
      ink.get(horizon(planExpedition(1, 0, host, origin), 'N')),
      ink.get(horizon(planExpedition(1, 0, host), 'N')),
    );
  }
});

test('the planetary height survey meets at every cardinal corner and has its own cache generation', () => {
  const signatures = new Set<string>();
  assert.deepEqual(Object.keys(histories).sort(), provinces.map((p) => p.id).sort());
  for (const p of provinces) {
    const [origin, nextSite] = PLANETS.get(p.id)!.regions;
    const site = landing(origin!)!;
    assert.deepEqual(groundBelow({ province: p, at: '' }), site);
    assert.deepEqual(groundBelow({ province: p, at: 'alien' }), site);
    for (const at of PLANETS.get(p.id)!.regions) assert.deepEqual(groundBelow({ province: p, at }), landing(at));
    const sample = transect(site);
    for (const [i, face] of sides.entries()) {
      const next = sides[(i + 1) % 4]!;
      for (const distance of [486, 1440, 1840]) {
        const a = sample(face, 832, distance);
        assert.ok(Number.isFinite(a.relief + a.ledge + a.bedding + a.wet));
        assert.deepEqual(a, sample(next, 128, distance));
      }
    }
    const profile = sides.map((face) => sample(face, 480, 1440).relief);
    assert.notDeepEqual(
      profile,
      sides.map((face) => transect(landing(nextSite!)!)(face, 480, 1440).relief),
    );
    signatures.add(profile.join('/'));
  }
  assert.equal(signatures.size, provinces.length);
  const host = provinces[1];
  const legacy = horizon(planExpedition(1, 0, host), 'N');
  const current = horizon(planExpedition(109, 0, host), 'N');
  assert.notEqual(current, legacy);
  assert.notEqual(ink.get(current), ink.get(legacy));
  assert.equal(current, horizon(planExpedition(136, 4, host), 'N'));
});
