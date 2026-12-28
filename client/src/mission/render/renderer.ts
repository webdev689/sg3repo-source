import { trimGround } from './residency.ts';
// The Hollow Orbit's world renderer over WebGPU, drawing what ChatGPT's `src/render.js` draws, the way it draws it:
// shapes built on the CPU between `begin` and `end`, cached batches built once and drawn on each frame that names
// them. `end` draws all that is solid, nothing of it covered by the sky, which comes after; then what blends with
// what is behind it: every batch's sprites and contact marks, vehicles' glass, and last the glows, added without depth
// writes. Uniforms are written once, at `end`, so the last `light` of a frame lights all of it, as the reference's do.
import { actorDepth, actorSampler } from '../../gpu/actorShadow.ts';
import { castPipeline, CONTACT_BLEND, shadowLayout } from '../../gpu/missionShadow.ts';
import { BUFFER_USAGE, SHADER_STAGE, TEXTURE_USAGE } from '../../gpu/usage.ts';
import { timing, unstamped } from '../../gpu/gpuTimer.ts';
import { levels, mipmapper } from '../../gpu/mipmaps.ts';
import { SAMPLES } from '../../gpu/surface.ts';
import { focuser } from './focus.ts';
import type { Camera, FieldG, Overhead, Picture, Point } from './g.ts';
import { modelFleet, POSE, POSE_FLOATS } from './modelFleet.ts';
import { overhead } from './overhead.ts';
import {
  type Basis,
  type Bucket,
  type Mode,
  basis,
  billboard,
  box,
  bucket,
  face,
  glow,
  ground,
  group,
  modelPlanes,
  pack,
  project,
  rgb,
  type Rgb,
  rod,
  roundly,
  sheet,
  v,
  zoom,
} from './geometry.ts';
import { columns, gradeKey, rows } from './foliage.ts';
import { skyTint } from './fieldSun.ts';
import { fieldShadows, lightWindow } from './fieldShadows.ts';
import { AT, FRAME_FLOATS } from './frameUniform.ts';
import { WORLD_SHADER, FIELD_SHADER } from './shader.ts';
import { gap, type Piece, pieces, within } from './pieces.ts';
import { sent, steps } from './repainted.ts';
import { strikeLayer } from './strikeLayer.ts';
import { wornModels } from './wornModels.ts';

/** A batch on the GPU: its pieces in drawing order, and the buffer of their vertices (none when it has none). */
interface Batch {
  readonly pieces: readonly Piece[];
  readonly buffer: GPUBuffer | null;
  readonly models: Bucket['models'];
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
  const sunlight = outdoorStudy ? await fieldShadows(device, frameLayout, pictureLayout, VERTEX, stamps) : undefined;
  const receivers = sunlight?.layout ?? shadowLayout(device);
  // Group 3, in a mission alone, is what the strikes do to the ground.
  const strikes = outdoorStudy ? await strikeLayer(device, format, DEPTH, frameLayout, stamps) : undefined;
  const layout = device.createPipelineLayout({
    bindGroupLayouts: [frameLayout, pictureLayout, receivers, ...(strikes ? [strikes.layout] : [])],
  });
  // The sky and the glow test depth but never write it.
  const vertex = (mode: 4 | 6 | Mode): GPUVertexState => {
    if (mode === 4) return { module, entryPoint: 'sky_corner' };
    if (mode === 6) return { module, entryPoint: 'model_vertex', buffers: [VERTEX, POSE], constants: { mode } };
    return { module, entryPoint: 'world_vertex', buffers: [VERTEX], constants: { mode } };
  };
  // Only a picture's edges are cut out sample by sample. What fills its pixels says nothing of its samples, so that the
  // card may hide it behind what is nearer before it shades it.
  const entry = (mode: 4 | 6 | Mode) => (mode === 1 || mode === 2 || mode === 6 ? 'world_fragment' : 'whole_fragment');
  const made = (mode: 4 | 6 | Mode, blend?: GPUBlendState) =>
    device.createRenderPipelineAsync({
      layout,
      vertex: vertex(mode),
      fragment: {
        module,
        entryPoint: entry(mode),
        constants: { mode },
        targets: [{ format, ...(blend && { blend }) }],
      },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
      multisample: { count: SAMPLES },
      depthStencil: {
        format: DEPTH,
        depthWriteEnabled: mode !== 4 && mode !== 5 && mode !== 3,
        depthCompare: 'greater-equal',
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
    focuser(device, format, stamps),
  ]);
  const pipelines: Record<Exclude<Mode, 7>, GPURenderPipeline> = {
    0: plain,
    1: tiled,
    2: sprited,
    3: contact,
    5: glowing,
  };
  const bodies = () => {
    const shadow = actorDepth(device).createView();
    const entries = [shadow, actorSampler(device)].map((resource, binding) => ({ binding, resource }));
    return { shadow, group: device.createBindGroup({ layout: receivers, entries }) };
  };
  const actors = sunlight ? undefined : bodies(),
    shadow = actors?.shadow;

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
  const pictured = (texture: GPUTexture) =>
    device.createBindGroup({
      layout: pictureLayout,
      entries: [
        { binding: 0, resource: texture.createView() },
        { binding: 1, resource: blended },
      ],
    });
  let aloft: readonly Overhead[] = [];
  const hang = outdoorStudy ? await overhead(device, module, layout, pictured, { format, depth: DEPTH }) : undefined;
  // A copy from a canvas is drawn into its texture, which WebGPU allows only into a render attachment.
  const shown = (width: number, height: number, mipLevelCount = levels(width, height)): Shown => {
    const texture = device.createTexture({
      size: [width, height],
      mipLevelCount,
      format: 'rgba8unorm',
      usage: TEXTURE_USAGE.textureBinding | TEXTURE_USAGE.copyDestination | TEXTURE_USAGE.renderAttachment,
    });
    return { texture, group: pictured(texture) };
  };
  // Draws with no picture still need one bound: they never read it.
  const blank = shown(1, 1).group;

  // A picture's texture is let go once it is undrawn for a while, not to the collector, which never sees the GPU's
  // memory: a cache that drops a picture for a new one (the Bulwark's cels) would keep every texture it made.
  // The last level of the plant sheet is one texel per cell. Never average separate species together.
  const beds = new WeakSet<Picture>();
  const textures = new Map<Picture, Shown & { drawn: number }>(),
    marked = new WeakSet<Picture>(),
    statics = new Map<string, { batch: Batch; revision: string; touched: number }>();
  let lastTerrain: string | undefined,
    terrainChanged = false,
    staticBytes = 0;
  const forget = () => {
    for (const { batch } of statics.values()) batch.buffer?.destroy();
    statics.clear();
    staticBytes = 0;
  };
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
        tx = {
          ...shown(width, height, beds.has(c) ? levels(width / columns, height / rows) : steps(c, width, height)),
          drawn: frames,
        };
        textures.set(c, tx);
      }
      if (!sent(device.queue, c, tx.texture)) {
        const onto = { texture: tx.texture, premultipliedAlpha: true };
        device.queue.copyExternalImageToTexture({ source: c }, onto, [c.width, c.height]);
        mipmaps((copies ??= device.createCommandEncoder()), tx.texture);
      }
      marked.delete(c);
    }
    tx.drawn = frames;
    return tx.group;
  }
  const textureOf = (c: Picture): GPUTexture => (useTex(c), textures.get(c)!.texture);

  // The frame's vertices are packed into `spare` and copied into `dynamic`, both kept and grown as frames grow.
  let spare: Float32Array | null = null,
    dynamic: GPUBuffer | null = null;
  const vertices = BUFFER_USAGE.vertex | BUFFER_USAGE.copyDestination;
  function finish(o: Bucket, stable: boolean): Batch {
    const { specs, data, count } = pack(o, stable ? null : spare);
    const { models } = o;
    if (!count) return { pieces: [], models, buffer: null };
    if (stable) {
      const kept = pieces(specs, data);
      const buffer = device.createBuffer({ size: data.byteLength, usage: vertices });
      device.queue.writeBuffer(buffer, 0, data);
      return { pieces: kept, models, buffer };
    }
    spare = data;
    if (!dynamic || dynamic.size < data.byteLength) {
      dynamic?.destroy();
      dynamic = device.createBuffer({ size: data.byteLength, usage: vertices });
    }
    device.queue.writeBuffer(dynamic, 0, data, 0, count);
    return { pieces: [{ specs }], models, buffer: dynamic };
  }

  let m: Basis = basis({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }),
    b: Bucket = bucket(),
    list: Batch[] = [],
    casters: Batch[] = [],
    depth: GPUTexture | null = null,
    samples: GPUTexture | null = null,
    screen = target();

  const planes = () => modelPlanes(g.cam, m, uniforms[AT.zoomX]!, uniforms[AT.zoomY]!);
  const fleet = modelFleet(device, POSE_FLOATS);
  const worn = strikes
    ? wornModels(device, {
        ...{ format, depth: DEPTH, vertex: VERTEX, frame: frameLayout, shadows: receivers, strikes: strikes.layout },
      })
    : undefined;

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
      uniforms[AT.steadyLeaves] = Number(!!c.steadyLeaves);
      uniforms[AT.gallery] = c.gallery ? 1 : 0;
      if (sunlight) uniforms.set(lightWindow(c), AT.sunX);
      uniforms[AT.slope] = c.solar?.slope ?? 0;
      if (c.solar) uniforms.set(c.solar.direction, AT.star);
      m = basis(c);
      uniforms.set(m.R, AT.R);
      uniforms.set(m.U, AT.U);
      uniforms.set(m.F, AT.F);
      uniforms.set([c.x, c.y, c.z, m.scale], AT.eye);
      uniforms[AT.farZ] = out ? 680 : 36;
      uniforms[AT.day] = out ? 1 : 0;
      uniforms.set(rgb(out ? '#dac19b' : '#1c2830'), AT.haze);
      uniforms.set(rgb(out ? '#44555f' : '#111822'), AT.zenith);
      const air = c.atmosphere;
      // Do not leave hundreds of unseen cells resident after switching worlds, nor what stood on them.
      // Keep the cache when changing orders or using the lower gallery.
      if (air?.terrainKey && air.terrainKey !== lastTerrain) {
        forget();
        terrainChanged = lastTerrain !== undefined;
        lastTerrain = air.terrainKey;
      }
      uniforms[AT.front] = air?.front ?? -1;
      uniforms.set(air?.bedding ?? [0, 0, 0, 0], AT.bedding);
      uniforms.set(c.wake ?? [0, 0, 0, 0], AT.wake);
      if (air) {
        uniforms.set(skyTint(rgb(air.haze), c.solar, true), AT.haze);
        uniforms.set(skyTint(rgb(air.zenith), c.solar, false), AT.zenith);
        uniforms.set(rgb(air.water), AT.water);
        uniforms[AT.farZ] = air.visibility;
        uniforms.set(air.weather?.wave ?? [1, 0, 0], AT.wave);
        uniforms[AT.climate] = air.weather?.climate ?? 0;
        uniforms[AT.lightning] = air.weather?.lightning ?? 0;
        uniforms[AT.holdWeather] = air.weather && !air.weather.fixed ? 0 : 1;
        for (const i of [0, 1]) {
          const moon = (c.solar?.moons ?? air.moons)[i];
          const j = i ? AT.second : AT.first;
          uniforms.set(moon?.direction ?? [0, 0, 0], j);
          uniforms[j + 3] = moon ? Math.sin(moon.radius) : 0;
          uniforms.set(moon ? [moon.seed & 65535, moon.seed >>> 16, 0] : [0, 0, 0], i ? AT.seedB : AT.seedA);
          uniforms[(i ? AT.seedB : AT.seedA) + 2] = c.solar?.gains[i] ?? 0;
        }
      }
      uniforms[AT.height] = screen.height;
      [uniforms[AT.zoomX], uniforms[AT.zoomY]] = zoom(screen.width, screen.height);
      strikes?.see(c, m, 2 / (screen.height * m.scale * uniforms[AT.zoomY]!));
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
          staticBytes += (batch.buffer?.size ?? 0) - (entry?.batch.buffer?.size ?? 0);
          entry?.batch.buffer?.destroy();
          entry = { batch, revision, touched: frames };
          statics.set(key, entry);
        } finally {
          b = prev;
        }
      }
      entry.touched = frames;
      if (sunlight && (usage === 'light' || usage === 'both')) casters.push(entry.batch);
      if (usage === 'visible' || usage === 'both') list.push(entry.batch);
    },
    model(mesh, x, y, z, origin, tint, wear) {
      if (!mesh.vertices.length || (wear && worn?.take(mesh, [...x, ...y, ...z, ...origin, ...tint, ...wear]))) return;
      group((b.models ??= new Map()), mesh).push(...x, ...y, ...z, ...origin, ...tint);
    },
    tri: (p, q, r, c, settle) => face(b.plain, p, q, r, null, c, settle),
    quad: (p, q, r, s, c) => face(b.plain, p, q, r, s, c),
    ground: (...corners) => ground(b.plain, ...corners),
    box: (...shape) => box(b.plain, ...shape),
    rod: (p, q, r, c, sides) => rod(b.plain, p, q, r, c, roundly(r, sides)),
    tile: (c, p, q, r, s, uv) => sheet(group(b.tile, c), p, q, r, s, WHITE, uv),
    sprite(c, x, y, z, w, h, deck, sway, went) {
      // Foliage has neither an eye-ray adjustment nor a strike body. Use those two fields for tint and
      // a one-based cell number instead. Zero is a whole picture from the original herbarium.
      const leaves = typeof sway === 'object' ? sway : undefined;
      const cell = leaves?.cell === undefined ? 0 : leaves.cell + 1;
      if (cell) beds.add(c);
      const size: Rgb = sway ? [leaves?.mirror ? -w : w, -h, leaves?.tint ?? 0xffffff] : [w, h, 1];
      const slot = sway ? cell : went && strikes?.went(went);
      billboard(group(b.sprite, c), [x, y, z], size, g.cam, deck, slot, leaves ? gradeKey(leaves.dx, leaves.dz) : 0);
    },
    casts: !!caster,
    cast(c, x, y, z, w, h, uv) {
      if (!caster) return;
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
    contact(x, y, z, across, depth, opacity = 0.56, sole, rise, detail) {
      const batch = group(b.contact, sole?.[0] ?? null);
      const source: Rgb = sole
        ? [opacity, sole[1], sole[2] - 1]
        : [opacity, detail === 'blade' ? 1 : detail === 'chip' ? 2 : 0, -1];
      // A cached ground mark belongs to the world even if a rolled or pitched camera first sees this tile.
      const rightX = detail ? 1 : m.R[0],
        rightZ = detail ? 0 : m.R[2];
      const corner = (u: number, d: number): Point => {
        const [s, t] = [2 * u - 1, 2 * d - 1];
        const px = x + rightX * s * across - rightZ * t * depth,
          pz = z + rightZ * s * across + rightX * t * depth;
        return [px, y + (rise?.(px, pz) ?? 0), pz];
      };
      // As fine as `groundStamp` cuts a mark laid over the same ground.
      const cut = rise ? Math.max(1, Math.ceil(Math.max(across, depth) * 6)) : 1;
      /** The corners along one line of its cuts, which the parts on both sides of it share. */
      const line = (d: number) => Array.from({ length: cut + 1 }, (_, i) => corner(i / cut, d));
      let above = line(0);
      for (let j = 0; j < cut; j++) {
        const [t, d] = [j / cut, (j + 1) / cut],
          below = line(d);
        for (let i = 0; i < cut; i++) {
          const at = [i / cut, t, (i + 1) / cut, d] as const;
          sheet(batch, above[i]!, above[i + 1]!, below[i + 1]!, below[i]!, source, at);
        }
        above = below;
      }
    },
    glow: (...shape) => glow(b.glow, m, ...shape),
    overhead: (ships) => void (aloft = ships),
    end() {
      uniforms.set(g.cam.vault || [-1, 0, 0], AT.vault);
      list.push(finish(b, false));
      const cast = ({ pieces }: Batch) => pieces.flatMap(({ specs }) => specs.filter(({ mode }) => mode === 7));
      const active = !!caster && !!shadow && list.some((batch) => cast(batch).length > 0);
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
      const hot = strikes?.hot();
      const encoder = device.createCommandEncoder();
      sunlight?.bake(encoder, g.cam, frameGroup, casters, useTex);
      if (active) {
        const light = encoder.beginRenderPass({
          ...timing(stamps),
          colorAttachments: [],
          depthStencilAttachment: { view: shadow, depthLoadOp: 'clear', depthClearValue: 1, depthStoreOp: 'store' },
        });
        light.setPipeline(caster);
        light.setBindGroup(0, frameGroup);
        for (const batch of list) {
          const specs = cast(batch);
          if (!batch.buffer || !specs.length) continue;
          light.setVertexBuffer(0, batch.buffer);
          for (const { tex, len, off } of specs) {
            if (!tex) continue;
            light.setBindGroup(1, useTex(tex));
            light.draw(len, 1, off);
          }
        }
        light.end();
      }
      strikes?.heat(encoder, frameGroup, screen.width, screen.height);
      const pass = encoder.beginRenderPass({
        ...timing(stamps),
        colorAttachments: [
          {
            view: samples.createView(),
            resolveTarget: (glass || hot ? focus.world(screen) : screen).createView({ mipLevelCount: 1 }),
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
      const shadeGroup = sunlight?.group ?? actors!.group;
      pass.setBindGroup(0, frameGroup);
      pass.setBindGroup(1, blank);
      pass.setBindGroup(2, shadeGroup);
      if (strikes) pass.setBindGroup(3, strikes.group);
      // All but the farthest plane: a field is seen past it.
      const sides = planes().slice(0, 5);
      // Every piece that may show, in the order the frame named the batches.
      const seen: (Piece & { readonly buffer: GPUBuffer; readonly far: number })[] = [];
      for (const { buffer, pieces } of list)
        for (const piece of pieces)
          if (buffer && within(piece, sides)) seen.push({ specs: piece.specs, buffer, far: gap(piece, g.cam) });
      const faces = (drawn: typeof seen, ...modes: readonly Mode[]) => {
        let using: GPURenderPipeline | undefined, from: GPUBuffer | undefined;
        for (const { specs, buffer } of drawn)
          for (const { mode, tex, off, len } of specs) {
            if (mode === 7 || !modes.includes(mode)) continue;
            if (tex) pass.setBindGroup(1, useTex(tex));
            if (from !== buffer) pass.setVertexBuffer(0, (from = buffer));
            if (using !== pipelines[mode]) pass.setPipeline((using = pipelines[mode]));
            pass.draw(len, 1, off);
          }
      };
      // Over open country the nearest come first, so that less of the land is shaded only to be hidden. Of two faces at
      // one depth the later shows, so elsewhere the order they are named in stands.
      faces(sunlight ? [...seen].sort((a, b) => a.far - b.far) : seen, 0, 1);
      const models = list.map((batch) => batch.models);
      fleet.draw(pass, modeled, models, planes, frames, (atlas) => pass.setBindGroup(1, useTex(atlas)));
      worn?.draw('solid', pass, planes, frames, textureOf);
      // Whatever its own depth, all that is past the ground is drawn at the farthest there is: any ground hides it.
      const { width, height } = screen;
      pass.setBindGroup(1, blank);
      pass.setViewport(0, 0, width, height, 0, 0);
      pass.setPipeline(sky);
      pass.draw(3);
      hang?.(pass, aloft);
      if (strikes?.behind(pass)) {
        pass.setBindGroup(1, blank);
        pass.setBindGroup(2, shadeGroup);
      }
      pass.setViewport(0, 0, width, height, 0, 1);
      faces(seen, 2, 3);
      worn?.draw('glass', pass, planes, frames, textureOf);
      // The glows read no picture, but one of their own layout still has to be bound.
      pass.setBindGroup(1, blank);
      faces(seen, 5);
      strikes?.over(pass);
      pass.end();
      if (glass || hot) focus.draw(encoder, screen, glass, hot);
      device.queue.submit(copies ? [copies.finish(), encoder.finish()] : [encoder.finish()]);
      copies = null;
      // Check after submission, including the first frame at a smaller budget. An entry
      // last used in an earlier submission is safe to retire even on a short trip.
      const budget = (g.cam.economy ? 96 : 224) * 1024 * 1024;
      if (sunlight && staticBytes > budget) staticBytes = trimGround(statics, frames, budget, staticBytes);
      ++frames;
      if (!terrainChanged && frames % UNDRAWN_MOST !== 0) return;
      // Retain shared pictures and meshes that also appeared on the new planet.
      const oldest = frames - (terrainChanged ? 1 : UNDRAWN_MOST);
      terrainChanged = false;
      for (const [c, { texture, drawn }] of textures) {
        if (drawn >= oldest) continue;
        texture.destroy();
        textures.delete(c);
      }
      fleet.prune(oldest);
      worn?.prune(oldest);
    },
    release() {
      forget();
      sunlight?.release();
      for (const held of [depth, samples, dynamic]) held?.destroy();
      depth = samples = dynamic = spare = null;
      focus.release();
      for (const { texture } of textures.values()) texture.destroy();
      textures.clear();
      fleet.prune(Infinity);
      worn?.prune(Infinity);
    },
  };
  return g;
}
