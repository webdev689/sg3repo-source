// The Hollow Orbit's world renderer over WebGPU, drawing what ChatGPT's `src/render.js` draws, the way it draws it:
// shapes built on the CPU between `begin` and `end`, cached batches built once and drawn on each frame that names
// them, then at `end` the sky, every batch's plain faces, tiles and sprites with depth, and last their glows added
// without depth writes. Uniforms are written once, at `end`, so the last `light` of a frame lights all of it, as the
// reference's do.
import { actorDepth, actorSampler } from '../../gpu/actorShadow.ts';
import { castPipeline, CONTACT_BLEND, shadowLayout } from '../../gpu/missionShadow.ts';
import { BUFFER_USAGE, SHADER_STAGE, TEXTURE_USAGE } from '../../gpu/usage.ts';
import { unstamped } from '../../gpu/gpuTimer.ts';
import { levels, mipmapper } from '../../gpu/mipmaps.ts';
import { SAMPLES } from '../../gpu/surface.ts';
import { focuser } from './focus.ts';
import type { Camera, FieldG, Model, Picture, Point } from './g.ts';
import {
  FLOATS,
  type Basis,
  type Bucket,
  type Mode,
  type Spec,
  basis,
  box,
  bucket,
  face,
  glow,
  ground,
  group,
  modelPlanes,
  modelVisible,
  pack,
  project,
  rgb,
  type Rgb,
  rod,
  sheet,
  v,
  zoom,
} from './geometry.ts';
import { fieldShadows, lightWindow } from './fieldShadows.ts';
import { AT, FRAME_FLOATS } from './frameUniform.ts';
import { WORLD_SHADER, FIELD_SHADER } from './shader.ts';
import { strikeLayer } from './strikeLayer.ts';

/** A batch on the GPU: its specs in drawing order, and the buffer of their vertices (none when it has none). */
interface Batch {
  readonly specs: readonly Spec[];
  readonly buffer: GPUBuffer | null;
  readonly models: Bucket['models'];
}

interface Resident {
  readonly buffer: GPUBuffer;
  readonly poses: number[];
  drawn: number;
}

/** A picture's texture, and the bind group the shader reads it through. */
interface Shown {
  readonly texture: GPUTexture;
  readonly group: GPUBindGroup;
}

/** How many frames a picture's texture is kept undrawn: ten seconds at 60 a second. */
const UNDRAWN_MOST = 600;

/** The depth buffer's format: floats, with depth reversed (near 1, far 0), keep their precision far off, where a
 * fixed-point depth made a decal and the floor under it trade places frame by frame. Sol Court's depth is the same. */
const DEPTH: GPUTextureFormat = 'depth32float';

/** The one vertex: position at 0, colour at 12, texture coordinate at 24. */
const VERTEX: GPUVertexBufferLayout = {
  arrayStride: 32,
  attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x3' },
    { shaderLocation: 1, offset: 12, format: 'float32x3' },
    { shaderLocation: 2, offset: 24, format: 'float32x2' },
  ],
};

// A model's second buffer advances only between instances. Five vec3s
// are the three basis columns, origin and tint, with no uniform padding.
const POSE_FLOATS = 15;
const POSE: GPUVertexBufferLayout = {
  arrayStride: POSE_FLOATS * 4,
  stepMode: 'instance',
  attributes: [3, 4, 5, 6, 7].map((shaderLocation, i) => ({ shaderLocation, offset: i * 12, format: 'float32x3' })),
};

/** Glow adds its light to what is drawn: ONE, ONE. */
const ADD: GPUBlendState = {
  color: { srcFactor: 'one', dstFactor: 'one' },
  alpha: { srcFactor: 'one', dstFactor: 'one' },
};

// In the survey, light passing through the edge of a leaf can cover a
// fraction of a sample. Composite that fraction over the existing colour.
const FOLIAGE: GPUBlendState = {
  color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
  alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
};

const WHITE = [1, 1, 1] as const;

/**
 * A world renderer drawing into the texture `target` gives as each frame begins, the screen's picture (768×432 at
 * 16∶9), on `device`; its pipelines made without stalling the thread. Each frame is `begin`, the shapes, then `end`,
 * which draws it. Pictures are uploaded the first time they are drawn and again after `dirty`.
 */
export async function renderer(
  device: GPUDevice,
  target: () => GPUTexture,
  stamps = unstamped,
  outdoorStudy = false,
): Promise<FieldG> {
  const { format } = target();
  const module = outdoorStudy
    ? device.createShaderModule({ code: FIELD_SHADER })
    : device.createShaderModule({ code: WORLD_SHADER });
  const both = SHADER_STAGE.vertex | SHADER_STAGE.fragment;
  const frameLayout = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: both, buffer: {} }] });
  const pictureLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: SHADER_STAGE.fragment, texture: {} },
      { binding: 1, visibility: SHADER_STAGE.fragment, sampler: {} },
    ],
  });
  // Group 2 holds what shades the world: the fixed sun over an outdoor study, the moving bodies everywhere else.
  const sunlight = outdoorStudy ? await fieldShadows(device, frameLayout, pictureLayout, VERTEX) : undefined;
  const receivers = sunlight?.layout ?? shadowLayout(device);
  // Group 3, in a mission alone, is what the strikes do to the ground.
  const strikes = outdoorStudy ? await strikeLayer(device, format, DEPTH, frameLayout) : undefined;
  const layout = device.createPipelineLayout({
    bindGroupLayouts: [frameLayout, pictureLayout, receivers, ...(strikes ? [strikes.layout] : [])],
  });
  // The sky is drawn with no depth test, as the reference draws it; glow tests depth but never writes it.
  const vertex = (mode: 4 | 6 | Mode): GPUVertexState => {
    if (mode === 4) return { module, entryPoint: 'sky_corner' };
    if (mode === 6) return { module, entryPoint: 'model_vertex', buffers: [VERTEX, POSE], constants: { mode } };
    return { module, entryPoint: 'world_vertex', buffers: [VERTEX], constants: { mode } };
  };
  const made = (mode: 4 | 6 | Mode, blend?: GPUBlendState) =>
    device.createRenderPipelineAsync({
      layout,
      vertex: vertex(mode),
      fragment: {
        module,
        entryPoint: 'world_fragment',
        constants: { mode },
        targets: [{ format, ...(blend && { blend }) }],
      },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
      multisample: { count: SAMPLES },
      depthStencil: {
        format: DEPTH,
        depthWriteEnabled: mode !== 4 && mode !== 5 && mode !== 3,
        depthCompare: mode === 4 ? 'always' : 'greater-equal',
      },
    });
  const [sky, plain, tiled, sprited, glowing, modeled, contact, caster, mipmaps, focus] = await Promise.all([
    made(4),
    made(0),
    made(1),
    made(2, outdoorStudy ? FOLIAGE : undefined),
    made(5, ADD),
    made(6),
    made(3, CONTACT_BLEND),
    sunlight ? undefined : castPipeline(device, module, frameLayout, pictureLayout, VERTEX),
    mipmapper(device, 'rgba8unorm'),
    focuser(device, format),
  ]);
  const pipelines: Record<Exclude<Mode, 7>, GPURenderPipeline> = {
    0: plain,
    1: tiled,
    2: sprited,
    3: contact,
    5: glowing,
  };
  const shadow = actorDepth(device).createView();
  const shadeGroup =
    sunlight?.group ??
    device.createBindGroup({
      layout: receivers,
      entries: [
        { binding: 0, resource: shadow },
        { binding: 1, resource: actorSampler(device) },
      ],
    });

  const uniforms = new Float32Array(FRAME_FLOATS);
  const frameBuffer = device.createBuffer({
    size: uniforms.byteLength,
    usage: BUFFER_USAGE.uniform | BUFFER_USAGE.copyDestination,
  });
  const frameGroup = device.createBindGroup({
    layout: frameLayout,
    entries: [{ binding: 0, resource: { buffer: frameBuffer } }],
  });
  const blended = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
  // A copy from a canvas is drawn into its texture, which WebGPU allows only into a render attachment.
  const shown = (width: number, height: number): Shown => {
    const texture = device.createTexture({
      size: [width, height],
      mipLevelCount: levels(width, height),
      format: 'rgba8unorm',
      usage: TEXTURE_USAGE.textureBinding | TEXTURE_USAGE.copyDestination | TEXTURE_USAGE.renderAttachment,
    });
    const entries = [
      { binding: 0, resource: texture.createView() },
      { binding: 1, resource: blended },
    ];
    return { texture, group: device.createBindGroup({ layout: pictureLayout, entries }) };
  };
  // Draws with no picture still need one bound: they never read it.
  const blank = shown(1, 1).group;

  // A picture's texture is let go once it is undrawn for a while, not to the collector, which never sees the GPU's
  // memory: a cache that drops a picture for a new one (the Bulwark's cels) would keep every texture it made.
  const textures = new Map<Picture, Shown & { drawn: number }>(),
    marked = new WeakSet<Picture>(),
    statics = new Map<string, { batch: Batch; revision: string }>();
  let lastTerrain: string | undefined;
  let frames = 0,
    // The smaller copies of the frame's uploads, drawn before the frame that shows them.
    copies: GPUCommandEncoder | null = null;
  /** `c`'s bind group, its picture uploaded the first time, again once marked dirty, and again once let go. */
  function useTex(c: Picture): GPUBindGroup {
    let tx = textures.get(c);
    if (!tx || marked.has(c)) {
      // shortcut: a 0×0 picture gets a 1×1 texture left clear, where the reference samples black; give it the
      // reference's black if a 0×0 picture is ever drawn.
      const [width, height] = [Math.max(1, c.width), Math.max(1, c.height)];
      if (!tx || tx.texture.width !== width || tx.texture.height !== height) {
        tx?.texture.destroy();
        tx = { ...shown(width, height), drawn: frames };
        textures.set(c, tx);
      }
      device.queue.copyExternalImageToTexture({ source: c }, { texture: tx.texture, premultipliedAlpha: true }, [
        c.width,
        c.height,
      ]);
      mipmaps((copies ??= device.createCommandEncoder()), tx.texture);
      marked.delete(c);
    }
    tx.drawn = frames;
    return tx.group;
  }

  // The frame's vertices are packed into `spare` and copied into `dynamic`, both kept and grown as frames grow.
  let spare: Float32Array | null = null,
    dynamic: GPUBuffer | null = null;
  const vertices = BUFFER_USAGE.vertex | BUFFER_USAGE.copyDestination;
  function finish(o: Bucket, stable: boolean): Batch {
    const { specs, data, count } = pack(o, stable ? null : spare);
    const { models } = o;
    if (!count) return { specs, models, buffer: null };
    if (stable) {
      const buffer = device.createBuffer({ size: data.byteLength, usage: vertices });
      device.queue.writeBuffer(buffer, 0, data);
      return { specs, models, buffer };
    }
    spare = data;
    if (!dynamic || dynamic.size < data.byteLength) {
      dynamic?.destroy();
      dynamic = device.createBuffer({ size: data.byteLength, usage: vertices });
    }
    device.queue.writeBuffer(dynamic, 0, data, 0, count);
    return { specs, models, buffer: dynamic };
  }

  let m: Basis = basis({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }),
    b: Bucket = bucket(),
    list: Batch[] = [],
    casters: Batch[] = [],
    depth: GPUTexture | null = null,
    samples: GPUTexture | null = null,
    screen = target();

  // Pool poses from both cached and moving scenery. One draw per distinct
  // part, one contiguous pose upload, and no repeated mesh or atlas copies.
  const resident = new Map<Model, Resident>();
  let poses = new Float32Array(0),
    poseBuffer: GPUBuffer | null = null;
  function drawModels(pass: GPURenderPassEncoder): void {
    let count = 0;
    let planes: ReturnType<typeof modelPlanes> | undefined;
    for (const { models } of list) {
      if (!models) continue;
      // A cached pose can re-enter the view when the player turns. Cull
      // here, after the frame camera has been set, never in cache().
      planes ??= modelPlanes(g.cam, m, uniforms[AT.zoomX]!, uniforms[AT.zoomY]!);
      for (const [mesh, rows] of models) {
        let part = resident.get(mesh);
        for (let i = 0; i < rows.length; i += POSE_FLOATS) {
          if (!modelVisible(mesh, planes, rows, i)) continue;
          if (!part) {
            const buffer = device.createBuffer({ size: mesh.vertices.byteLength, usage: vertices });
            device.queue.writeBuffer(buffer, 0, mesh.vertices);
            part = { buffer, poses: [], drawn: frames };
            resident.set(mesh, part);
          }
          part.drawn = frames;
          for (let j = 0; j < POSE_FLOATS; j++) part.poses.push(rows[i + j]!);
          count += POSE_FLOATS;
        }
      }
    }
    if (!count) return;
    if (!poseBuffer || poses.length < count) {
      poses = new Float32Array(Math.max(poses.length * 2, count));
      poseBuffer?.destroy();
      poseBuffer = device.createBuffer({ size: poses.byteLength, usage: vertices });
    }
    pass.setPipeline(modeled);
    pass.setVertexBuffer(1, poseBuffer);
    let cursor = 0;
    let atlas: Picture | undefined;
    for (const [mesh, part] of resident) {
      if (!part.poses.length) continue;
      const start = cursor;
      poses.set(part.poses, cursor);
      cursor += part.poses.length;
      part.poses.length = 0;
      if (atlas !== mesh.texture) {
        atlas = mesh.texture;
        pass.setBindGroup(1, useTex(atlas));
      }
      pass.setVertexBuffer(0, part.buffer);
      pass.draw(mesh.vertices.length / FLOATS, (cursor - start) / POSE_FLOATS, 0, start / POSE_FLOATS);
    }
    device.queue.writeBuffer(poseBuffer, 0, poses, 0, count);
  }

  const g: FieldG = {
    cam: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 },
    ...(strikes && { strikes }),
    begin(c: Camera, out: boolean) {
      g.cam = c;
      screen = target();
      list = [];
      casters = [];
      b = bucket();
      uniforms[AT.flashRange] = 0;
      uniforms[AT.skyTime] = c.skyTime || 0;
      uniforms[AT.gallery] = c.gallery ? 1 : 0;
      if (sunlight) uniforms.set(lightWindow(c), AT.sunX);
      m = basis(c);
      uniforms.set(m.R, AT.R);
      uniforms.set(m.U, AT.U);
      uniforms.set(m.F, AT.F);
      uniforms.set([c.x, c.y, c.z], AT.eye);
      uniforms[AT.scale] = m.scale;
      uniforms[AT.farZ] = out ? 680 : 36;
      uniforms[AT.day] = out ? 1 : 0;
      uniforms.set(rgb(out ? '#dac19b' : '#1c2830'), AT.haze);
      uniforms.set(rgb(out ? '#44555f' : '#111822'), AT.zenith);
      const air = c.atmosphere;
      // Do not leave hundreds of unseen cells resident after switching worlds.
      // Keep the cache when changing orders or using the lower gallery.
      if (air?.terrainKey && air.terrainKey !== lastTerrain) {
        if (lastTerrain)
          for (const [key, item] of statics) {
            if (key.startsWith('ops-')) {
              item.batch.buffer?.destroy();
              statics.delete(key);
            }
          }
        lastTerrain = air.terrainKey;
      }
      uniforms[AT.front] = air?.front ?? -1;
      if (air) {
        uniforms.set(rgb(air.haze), AT.haze);
        uniforms.set(rgb(air.zenith), AT.zenith);
        uniforms.set(rgb(air.water), AT.water);
        uniforms[AT.farZ] = air.visibility;
        uniforms.set(air.weather?.wave ?? [1, 0, 0], AT.wave);
        uniforms[AT.climate] = air.weather?.climate ?? 0;
        uniforms[AT.lightning] = air.weather?.lightning ?? 0;
        uniforms[AT.holdWeather] = air.weather && !air.weather.fixed ? 0 : 1;
        for (const i of [0, 1]) {
          const moon = air.moons[i];
          const j = i ? AT.second : AT.first;
          uniforms.set(moon?.direction ?? [0, 0, 0], j);
          uniforms[j + 3] = moon ? Math.sin(moon.radius) : 0;
          uniforms.set(moon ? [moon.seed & 65535, moon.seed >>> 16, 0] : [0, 0, 0], i ? AT.seedB : AT.seedA);
        }
      }
      uniforms[AT.height] = screen.height;
      [uniforms[AT.zoomX], uniforms[AT.zoomY]] = zoom(screen.width, screen.height);
    },
    viewport: () => [screen.width, screen.height],
    project: (x, y, z) => project(g.cam, m, x, y, z, screen.width, screen.height),
    light(x, y, z, color, energy, range) {
      const [red, green, blue] = rgb(color);
      uniforms.set([x, y, z], AT.flashPoint);
      uniforms.set([red * energy, green * energy, blue * energy], AT.flashTint);
      uniforms[AT.flashRange] = range;
    },
    dirty(c) {
      marked.add(c);
    },
    cache(key, draw, revision = '', usage = 'both') {
      let entry = statics.get(key);
      if (!entry || entry.revision !== revision) {
        const prev = b;
        b = bucket();
        try {
          draw();
          const batch = finish(b, true);
          entry?.batch.buffer?.destroy();
          entry = { batch, revision };
          statics.set(key, entry);
        } finally {
          b = prev;
        }
      }
      if (sunlight && usage !== 'visible') casters.push(entry.batch);
      if (usage !== 'light') list.push(entry.batch);
    },
    model(mesh, x, y, z, origin, tint) {
      if (!mesh.vertices.length) return;
      group((b.models ??= new Map()), mesh).push(...x, ...y, ...z, ...origin, ...tint);
    },
    tri: (p, q, r, c) => face(b.plain, p, q, r, null, c),
    quad: (p, q, r, s, c) => face(b.plain, p, q, r, s, c),
    ground: (...corners) => ground(b.plain, ...corners),
    box: (...shape) => box(b.plain, ...shape),
    rod: (...shape) => rod(b.plain, ...shape),
    tile(c, p, q, r, s, uv) {
      const batch = group(b.tile, c);
      if (!uv) return sheet(batch, p, q, r, s, WHITE);
      const [left, top, right, bottom] = uv;
      v(batch, p, WHITE, left, top);
      v(batch, q, WHITE, right, top);
      v(batch, r, WHITE, right, bottom);
      v(batch, p, WHITE, left, top);
      v(batch, r, WHITE, right, bottom);
      v(batch, s, WHITE, left, bottom);
    },
    sprite(c, x, y, z, w, h, deck, sway) {
      const a: Point = [x, y, z],
        batch = group(b.sprite, c),
        // A negative packed height flags flexible foliage without adding a second sprite batch.
        size: Rgb = [w, sway && g.cam.atmosphere ? -h : h, 1];
      sheet(batch, a, a, a, a, size);
      if (deck === undefined || !(deck > y && deck < y + h && g.cam.y > deck)) return;
      // The native camera sees the foremost claws below the billboard origin.
      // Keep the original triangles to preserve every UV above the floor.
      // Give the thin contact strip the depth of the ray/deck intersection.
      // 1/t=(eyeY-worldY)/(eyeY-deck) is affine along Y. Same texture and draw.
      const split = 1 - (deck - y) / h,
        low: Rgb = [w, h, (g.cam.y - y) / (g.cam.y - deck)];
      v(batch, a, size, 0, split);
      v(batch, a, size, 1, split);
      v(batch, a, low, 1, 1);
      v(batch, a, size, 0, split);
      v(batch, a, low, 1, 1);
      v(batch, a, low, 0, 1);
    },
    cast(c, x, y, z, w, h, uv) {
      const [l, t, r, d] = uv && uv !== 'fall' ? uv : [0, 0, 1, 1];
      const mode = uv === 'fall' ? 2 : uv ? 0 : 1;
      const p: Point = [x, y, z];
      const batch = group(b.cast, c);
      v(batch, p, [-w / 2, h, mode], l, t);
      v(batch, p, [w / 2, h, mode], r, t);
      v(batch, p, [w / 2, 0, mode], r, d);
      v(batch, p, [-w / 2, h, mode], l, t);
      v(batch, p, [w / 2, 0, mode], r, d);
      v(batch, p, [-w / 2, 0, mode], l, d);
    },
    contact(x, y, z, across, depth, opacity = 0.56, sole, rise) {
      const batch = group(b.contact, sole?.[0] ?? null);
      const source: Rgb = sole ? [opacity, sole[1], sole[2] - 1] : [opacity, 0, -1];
      const corner = (u: number, d: number) => {
        const [s, t] = [2 * u - 1, 2 * d - 1];
        const px = x + m.R[0] * s * across - m.R[2] * t * depth,
          pz = z + m.R[2] * s * across + m.R[0] * t * depth;
        v(batch, [px, y + (rise?.(px, pz) ?? 0), pz], source, u, d);
      };
      // As fine as `groundStamp` cuts a mark laid over the same ground.
      const cut = rise ? Math.max(1, Math.ceil(Math.max(across, depth) * 6)) : 1;
      for (let j = 0; j < cut; j++)
        for (let i = 0; i < cut; i++) {
          const [l, r, t, d] = [i / cut, (i + 1) / cut, j / cut, (j + 1) / cut];
          corner(l, t);
          corner(r, t);
          corner(r, d);
          corner(l, t);
          corner(r, d);
          corner(l, d);
        }
    },
    glow: (...shape) => glow(b.glow, m, ...shape),
    end() {
      uniforms.set(g.cam.vault || [-1, 0, 0], AT.vault);
      list.push(finish(b, false));
      const active = !!caster && list.some(({ specs }) => specs.some(({ mode }) => mode === 7));
      uniforms[AT.hasActors] = Number(active);
      device.queue.writeBuffer(frameBuffer, 0, uniforms);
      strikes?.upload();
      if (!depth || !samples || depth.width !== screen.width || depth.height !== screen.height) {
        depth?.destroy();
        samples?.destroy();
        const size = [screen.width, screen.height];
        depth = device.createTexture({
          size,
          format: DEPTH,
          sampleCount: SAMPLES,
          usage: TEXTURE_USAGE.renderAttachment,
        });
        samples = device.createTexture({ size, format, sampleCount: SAMPLES, usage: TEXTURE_USAGE.renderAttachment });
      }
      const { glass } = g.cam;
      const encoder = device.createCommandEncoder();
      sunlight?.bake(encoder, g.cam, frameGroup, casters, useTex);
      if (active) {
        const timed = stamps();
        const light = encoder.beginRenderPass({
          ...(timed && { timestampWrites: timed }),
          colorAttachments: [],
          depthStencilAttachment: { view: shadow, depthLoadOp: 'clear', depthClearValue: 1, depthStoreOp: 'store' },
        });
        light.setPipeline(caster);
        light.setBindGroup(0, frameGroup);
        for (const { buffer, specs } of list) {
          if (!buffer || !specs.some(({ mode }) => mode === 7)) continue;
          light.setVertexBuffer(0, buffer);
          for (const { mode, tex, len, off } of specs) {
            if (mode !== 7 || !tex) continue;
            light.setBindGroup(1, useTex(tex));
            light.draw(len, 1, off);
          }
        }
        light.end();
      }
      const timed = stamps();
      const pass = encoder.beginRenderPass({
        ...(timed && { timestampWrites: timed }),
        colorAttachments: [
          {
            view: samples.createView(),
            resolveTarget: (glass ? focus.world(screen) : screen).createView({ mipLevelCount: 1 }),
            loadOp: 'clear',
            clearValue: [0, 0, 0, 1],
            storeOp: 'discard',
          },
        ],
        depthStencilAttachment: {
          view: depth.createView(),
          depthLoadOp: 'clear',
          depthClearValue: 0,
          depthStoreOp: 'discard',
        },
      });
      pass.setBindGroup(0, frameGroup);
      pass.setBindGroup(1, blank);
      pass.setBindGroup(2, shadeGroup);
      if (strikes) pass.setBindGroup(3, strikes.group);
      pass.setPipeline(sky);
      pass.draw(3);
      if (strikes?.behind(pass)) {
        pass.setBindGroup(1, blank);
        pass.setBindGroup(2, shadeGroup);
      }
      for (const glowPass of [false, true]) {
        for (const { buffer, specs } of list) {
          if (buffer) pass.setVertexBuffer(0, buffer);
          for (const { mode, tex, off, len } of specs) {
            if (mode === 7 || (mode === 5) !== glowPass) continue;
            if (tex) pass.setBindGroup(1, useTex(tex));
            pass.setPipeline(pipelines[mode]);
            pass.draw(len, 1, off);
          }
        }
        if (!glowPass) drawModels(pass);
      }
      strikes?.over(pass);
      pass.end();
      if (glass) focus.draw(encoder, screen, glass);
      device.queue.submit(copies ? [copies.finish(), encoder.finish()] : [encoder.finish()]);
      copies = null;
      if (++frames % UNDRAWN_MOST !== 0) return;
      for (const [c, { texture, drawn }] of textures) {
        if (frames - drawn <= UNDRAWN_MOST) continue;
        texture.destroy();
        textures.delete(c);
      }
      for (const [part, { buffer, drawn }] of resident) {
        if (frames - drawn <= UNDRAWN_MOST) continue;
        buffer.destroy();
        resident.delete(part);
      }
      if (!resident.size && poseBuffer) {
        poseBuffer.destroy();
        poseBuffer = null;
        poses = new Float32Array(0);
      }
    },
  };
  return g;
}
