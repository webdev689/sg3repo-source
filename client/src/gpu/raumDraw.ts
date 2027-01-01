import type { UnionDeck } from './unionDeck.ts';
import { engraveRow, nameRows } from './courtMonument.ts';
import { courtLights } from './courtLamps.ts';
import { movingSurfaces } from './courtIndustry.ts';
import { fitFleet, preserveFleetPlates } from './courtFleet.ts';
import { airLane, reliefSlots } from './courtFlights.ts';
import { hoistPanther, type MotorPool } from './courtMotorPool.ts';
import { courtUniforms, weather } from './courtWeather.ts';
import { ACTOR_SHADOW_FORMAT, actorDepth, actorSampler } from './actorShadow.ts';
import { refreshDisplays, type CounterArt } from './marketSigns.ts';
import { courtSight } from './courtSight.ts';
import { COURT_LIMIT, courtLayers, courtTan, type CourtFigure } from './courtFigures.ts';
import { CARD_LIMIT, sprites } from './raumCards.ts';
import { cityAssets, motion, rest, shipName, visible, type Part, type ResidentFrame } from './raumData.ts';
import { basis, type Pose, type View } from './raumPath.ts';
import { CLOUDS, CROWD, RAUM_LENS, RAUM_SCENE } from './raumShaders.ts';
import { type Stamps, timing, unstamped } from './gpuTimer.ts';
import { levels, mipmapper } from './mipmaps.ts';
import { type Box, boxOf, joined, SAMPLES, slotsOf } from './surface.ts';
import { BUFFER_USAGE as buffersFlag, TEXTURE_USAGE as textureFlag } from './usage.ts';

export { courtLights };
export type { CourtFigure } from './courtFigures.ts';

const vertex: GPUVertexBufferLayout = {
  arrayStride: 48,
  attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x3' },
    { shaderLocation: 1, offset: 12, format: 'float32x3' },
    { shaderLocation: 2, offset: 24, format: 'float32x3' },
    { shaderLocation: 3, offset: 36, format: 'float32x2' },
    { shaderLocation: 4, offset: 44, format: 'float32' },
  ],
};
const format = 'rgba8unorm',
  depthFormat = 'depth32float';
/** The materials below this one carry a noise tile: the first of the materials picture's 4 × 5 tiles each. */
const NOISES = 10;

const depth: GPUDepthStencilState = { format: depthFormat, depthCompare: 'greater-equal', depthWriteEnabled: true };
const ink: GPUBlendState = {
  color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
  alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
};
const light: GPUBlendState = {
  color: { srcFactor: 'one', dstFactor: 'one' },
  alpha: { srcFactor: 'zero', dstFactor: 'one' },
};

/** The carrier's UVs place the Keel sheet in the last two rows of the five-row materials texture.
 * The Keel supplies one immutable sheet per fitting, shared across the orbital sweep and shuttle release. */
export function carrierAtlas(
  queue: Pick<GPUQueue, 'writeTexture'>,
  materials: GPUTexture,
  rebake: (sheet: GPUTexture) => void,
) {
  let current: ImageData | undefined;
  return (sheet: ImageData) => {
    if (sheet === current) return;
    const { width, height, data } = sheet;
    if (materials.width !== 1024 || materials.height !== 1280 || width !== 1024 || height !== 512)
      throw Error('The Keel atlas does not fit the Raum carrier');
    queue.writeTexture(
      { texture: materials, origin: [0, materials.height - height] },
      data,
      { bytesPerRow: width * 4 },
      { width, height },
    );
    rebake(materials);
    current = sheet;
  };
}

/** Every traffic UV comes from the commissioned mesh. Build its slots once,
 * without scanning the city or counting the simplified triangles a second time. */
function* plated(carrier: Part | undefined, corners: Float32Array, sheet: GPUTexture): Generator<Box> {
  if (!carrier) return;
  const end = (carrier.first + carrier.count) * 12;
  for (let i = carrier.first * 12; i < end; i += 36) yield boxOf(corners, i, 12, 9, sheet.width, sheet.height);
}

export async function raumDraw(
  device: GPUDevice,
  stamps: Stamps = unstamped,
  panther?: Promise<MotorPool | undefined>,
) {
  const lens = device.createShaderModule({ code: RAUM_LENS });
  const scene = device.createShaderModule({ code: RAUM_SCENE });
  const paint = device.createShaderModule({ code: CROWD });
  const pipeline = (desc: Omit<GPURenderPipelineDescriptor, 'layout'>) =>
    device.createRenderPipelineAsync({ ...desc, layout: 'auto' });
  const screen = (entryPoint: string, withDepth: boolean) =>
    pipeline({
      vertex: { module: lens, entryPoint: 'cover' },
      fragment: { module: lens, entryPoint, targets: [{ format }] },
      ...(withDepth
        ? {
            depthStencil: { ...depth, depthWriteEnabled: false },
            multisample: { count: SAMPLES },
          }
        : {}),
    });
  const surface = (blend?: GPUBlendState) =>
    pipeline({
      vertex: { module: scene, entryPoint: 'place', buffers: [vertex] },
      fragment: { module: scene, entryPoint: 'colour', targets: [blend ? { format, blend } : { format }] },
      depthStencil: { ...depth, depthWriteEnabled: !blend },
      multisample: { count: SAMPLES },
    });
  const [art, sky, finish, opaque, alpha, add, sun, bodies, crowd, mipmaps, roof, rain, vehicle] = await Promise.all([
    cityAssets(),
    screen('backdrop', true),
    screen('composite', false),
    surface(),
    surface(ink),
    surface(light),
    pipeline({
      vertex: { module: scene, entryPoint: 'fromSun', buffers: [vertex] },
      depthStencil: { ...depth, depthCompare: 'less' },
    }),
    pipeline({
      vertex: { module: scene, entryPoint: 'castPerson', buffers: [vertex] },
      fragment: { module: scene, entryPoint: 'cutPerson', targets: [] },
      depthStencil: { format: ACTOR_SHADOW_FORMAT, depthCompare: 'less', depthWriteEnabled: true },
    }),
    pipeline({
      vertex: { module: paint, entryPoint: 'cover' },
      fragment: { module: paint, entryPoint: 'faces', targets: [{ format }] },
    }),
    mipmapper(device, format),
    pipeline({
      vertex: { module: scene, entryPoint: 'fromSky', buffers: [vertex] },
      depthStencil: { ...depth, depthCompare: 'less' },
    }),
    pipeline({
      vertex: { module: scene, entryPoint: 'sprinkle' },
      fragment: { module: scene, entryPoint: 'falling', targets: [{ format, blend: ink }] },
      depthStencil: { ...depth, depthWriteEnabled: false },
      multisample: { count: SAMPLES },
    }),
    panther,
  ]);
  const city = art.city;
  fitFleet(city, art.vertices, art.extra);
  const cards = sprites(city, art.actors.width, art.actors.height);
  const lights = courtLights(city.lights);
  const upload = (bitmap: ImageBitmap, copies = 1) => {
    const size = [bitmap.width, bitmap.height];
    const texture = device.createTexture({
      size,
      mipLevelCount: copies,
      format,
      usage:
        textureFlag.textureBinding |
        textureFlag.copyDestination |
        textureFlag.renderAttachment |
        textureFlag.copySource,
    });
    device.queue.copyExternalImageToTexture({ source: bitmap }, { texture, premultipliedAlpha: true }, size);
    bitmap.close();
    return texture;
  };
  const pack = (size: number, usage: number) =>
    device.createBuffer({ size, usage: usage | buffersFlag.copyDestination });
  // The same field exterior the player can drive. The hull is static,
  // so the city and its shadow maps upload these vertices just once.
  let paintSheet: GPUTextureView | undefined;
  if (vehicle) {
    const size = [vehicle.hull.texture.width, vehicle.hull.texture.height];
    const t = device.createTexture({
      size,
      format,
      usage: textureFlag.textureBinding | textureFlag.copyDestination | textureFlag.renderAttachment,
    });
    device.queue.copyExternalImageToTexture({ source: vehicle.hull.texture }, { texture: t }, size);
    paintSheet = t.createView();
    const first = art.extra.reduce((n, partVertices) => n + partVertices.length, art.vertices.length) / 12;
    art.extra.push(hoistPanther(city, vehicle, first));
  }
  const params = new Float32Array(courtUniforms),
    transforms = new Float32Array((city.parts.length + 4) * 16);
  const view = pack(params.byteLength, buffersFlag.uniform),
    models = pack(transforms.byteLength, 0x80);
  // Each district already owns its vertex array. Upload consecutive ranges without duplicating
  // the base city or the districts in a combined CPU-side mesh.
  const moving = movingSurfaces(art.extra, art.vertices.length / 12);
  const chunks = [art.vertices, ...art.extra];
  const mesh = pack(
      chunks.reduce((bytes, chunk) => bytes + chunk.byteLength, 0),
      buffersFlag.vertex,
    ),
    flat = pack(CARD_LIMIT * 6 * 48, buffersFlag.vertex | buffersFlag.copySource);
  let offset = 0;
  for (const chunk of chunks) {
    device.queue.writeBuffer(mesh, offset, chunk);
    offset += chunk.byteLength;
  }
  const commander = device.createTexture({
    size: [48, 64, 1 + COURT_LIMIT],
    format,
    usage: textureFlag.textureBinding | textureFlag.copyDestination | textureFlag.renderAttachment,
  });
  const layers = courtLayers(device.queue, commander);
  // Four pixels lie between a tile and the next, which keeps them apart two smaller copies down.
  const surfaceArt = upload(art.atlas, 3),
    people = upload(art.actors),
    materials = upload(art.materials, 3);
  const atlas = surfaceArt.createView(),
    tiles = materials.createView(),
    stars = upload(art.sky).createView();
  // Each noise tile apart, with its smaller copies, read from far away as the average of the grains under a pixel;
  // read alone, one grain of many shows, a different one at each small step of the eye, and a far floor crawls.
  const [cellWidth, cellHeight] = [materials.width / 4, materials.height / 5];
  const noise = device.createTexture({
    size: [cellWidth, cellHeight, NOISES],
    format,
    mipLevelCount: levels(cellWidth, cellHeight),
    usage: textureFlag.textureBinding | textureFlag.copyDestination | textureFlag.renderAttachment,
  });
  const boxes = Object.values(city.tex).map(([x, y, w, h]): Box => [x, y, x + w, y + h]);
  const decals = slotsOf(device, surfaceArt.width, surfaceArt.height, boxes);
  const carrier = city.parts.find((part) => part.id === shipName);
  const plates = slotsOf(device, materials.width, materials.height, joined(plated(carrier, art.vertices, materials)));
  const texture = (width: number, height: number, fmt: GPUTextureFormat, sampleCount = 1) =>
    device.createTexture({
      size: [width, height],
      format: fmt,
      sampleCount,
      usage: textureFlag.textureBinding | textureFlag.renderAttachment,
    });
  const bind = (pipe: GPURenderPipeline, ...resources: GPUBindingResource[]) =>
    device.createBindGroup({
      layout: pipe.getBindGroupLayout(0),
      entries: resources.map((resource, binding) => ({ binding, resource })),
    });
  const shade = texture(2048, 2048, depthFormat).createView();
  const bake = device.createCommandEncoder();
  for (let i = 0; i < NOISES; i++)
    bake.copyTextureToTexture(
      { texture: materials, origin: [(i % 4) * cellWidth, Math.floor(i / 4) * cellHeight] },
      { texture: noise, origin: [0, 0, i] },
      [cellWidth, cellHeight],
    );
  if (carrier) preserveFleetPlates(bake, materials, flat);
  for (const sheet of [noise, surfaceArt, materials]) mipmaps(bake, sheet);
  const actors = texture(people.width, people.height, format).createView();
  const faces = bake.beginRenderPass({ colorAttachments: [{ view: actors, loadOp: 'clear', storeOp: 'store' }] });
  faces.setPipeline(crowd);
  faces.setBindGroup(0, bind(crowd, people.createView()));
  faces.draw(3);
  faces.end();
  const cast = bake.beginRenderPass({
    colorAttachments: [],
    depthStencilAttachment: { view: shade, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' },
  });
  cast.setPipeline(sun);
  cast.setVertexBuffer(0, mesh);
  for (const part of city.parts)
    if (!part.track.length && part.id !== shipName && part.max[1] < 85) cast.draw(part.count, 1, part.first);
  cast.end();
  // One top-down bake, independent of sun direction. Rain clips at the highest
  // surface and the street shader reads that very same map for wetness.
  const roofs = texture(384, 768, depthFormat).createView();
  const cover = bake.beginRenderPass({
    colorAttachments: [],
    depthStencilAttachment: { view: roofs, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' },
  });
  cover.setPipeline(roof);
  cover.setVertexBuffer(0, mesh);
  for (const part of city.parts)
    if (
      !part.track.length &&
      part.id !== shipName &&
      part.max[0] > -48 &&
      part.min[0] < 48 &&
      part.max[2] > -96 &&
      part.min[2] < 96
    )
      cover.draw(part.count, 1, part.first);
  cover.end();
  const rainBinding = device.createBindGroup({
    layout: rain.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: view } },
      { binding: 14, resource: roofs },
    ],
  });
  device.queue.submit([bake.finish()]);
  people.destroy();
  const smooth = device.createSampler({
    minFilter: 'linear',
    magFilter: 'linear',
    addressModeU: 'repeat',
    addressModeV: 'repeat',
  });
  const base = [{ buffer: view }, stars, smooth];
  const background = bind(sky, ...base);
  const actorShade = actorDepth(device).createView();
  const blended = device.createSampler({ minFilter: 'linear', magFilter: 'linear', mipmapFilter: 'linear' });
  const comparison = actorSampler(device);
  const portraits = commander.createView({ dimension: '2d-array' });
  const casters = device.createBindGroup({
    layout: bodies.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: view } },
      { binding: 3, resource: actors },
      { binding: 5, resource: blended },
      { binding: 8, resource: portraits },
    ],
  });
  const surfaces = [opaque, alpha, add].map((pipe) =>
    bind(
      pipe,
      { buffer: view },
      { buffer: models },
      atlas,
      actors,
      tiles,
      blended,
      shade,
      comparison,
      portraits,
      noise.createView({ dimension: '2d-array' }),
      device.createSampler({
        magFilter: 'linear',
        minFilter: 'linear',
        mipmapFilter: 'linear',
        addressModeU: 'repeat',
        addressModeV: 'repeat',
      }),
      decals.createView(),
      plates.createView(),
      actorShade,
      roofs,
      paintSheet ?? atlas,
    ),
  );
  interface Targets {
    readonly samples: GPUTexture;
    readonly scene: GPUTexture;
    readonly z: GPUTexture;
    /** What the last pass reads: in the clouds the scene and its depth, else the scene alone. */
    readonly clouded: GPUBindGroup;
    readonly clear: GPUBindGroup;
  }
  let targets: Targets | undefined;
  // Bound in place of a depth that nothing reads, so that a phone's GPU never has to write that out to memory.
  const unread = texture(1, 1, depthFormat, SAMPLES).createView();
  function fit(w: number, h: number) {
    if (!targets || targets.scene.width !== w || targets.scene.height !== h) {
      targets?.samples.destroy();
      targets?.scene.destroy();
      targets?.z.destroy();
      const samples = texture(w, h, format, SAMPLES);
      const scene = texture(w, h, format);
      const z = texture(w, h, depthFormat, SAMPLES);
      const post = (deep: GPUTextureView) => bind(finish, ...base, scene.createView(), deep);
      targets = { samples, scene, z, clouded: post(z.createView()), clear: post(unread) };
    }
    return targets;
  }
  let detail: GPUBuffer | undefined;
  let uploaded: Float32Array | undefined;
  let cabin: { deck: UnionDeck; mesh: GPUBuffer } | undefined;
  function loadCabin(deck?: UnionDeck) {
    if (cabin?.deck === deck) return;
    cabin?.mesh.destroy();
    cabin = undefined;
    if (!deck) return;
    const mesh = pack(deck.vertices.byteLength, buffersFlag.vertex);
    device.queue.writeBuffer(mesh, 0, deck.vertices);
    cabin = { deck, mesh };
  }
  /** Lets go of the screen-sized targets, about 36 bytes a pixel, once the court is left: the next frame fits them
   *  again. The scene itself is kept, so a return is instant. */
  function release() {
    detail?.destroy();
    detail = uploaded = undefined;
    loadCabin();
    targets?.samples.destroy();
    targets?.scene.destroy();
    targets?.z.destroy();
    targets = undefined;
  }
  function model(i: number, pose: Pose, keelScale = 0) {
    const [x, y, z] = basis(pose[3], pose[4], pose[5]);
    // The unused fourth component selects the local Keel transform in place().
    transforms.set([...x, keelScale, ...y, 0, ...z, 0, pose[0], pose[1], pose[2], 1], i * 16);
  }
  model(0, rest);
  // Static districts share the identity transform for every camera frame.
  city.parts.forEach((_part, index) => model(index + 1, rest));
  const poses = new Map<string, Pose>();
  const draws: number[] = [];
  const relief = airLane(city.parts);
  const sorties: number[] = [];
  function draw(
    target: GPUTexture,
    t: number,
    cam: View,
    transfer: number,
    steady: boolean,
    speaker: string,
    night: number,
    figures: readonly CourtFigure[] = [],
    conversationStart = 0,
    crowd?: readonly ResidentFrame[],
    deck?: UnionDeck,
    extra?: Float32Array,
  ) {
    const aspect = target.width / target.height,
      tan = courtTan(cam, aspect);
    const buffers = fit(target.width, target.height);
    loadCabin(deck);
    const clouded = t > CLOUDS[0] && t < CLOUDS[1];
    poses.clear();
    draws.length = 0;
    city.parts.forEach((part, i) => {
      if (deck) return;
      const pose = motion(part, t, cam);
      if (!pose) return;
      // A lamp or a halo that rides the part reaches further than the part does.
      poses.set(part.id, pose);
      if (!visible(part, pose, cam, aspect, tan)) return;
      draws.push(i);
      if (pose !== rest) model(i + 1, pose, part.keelScale);
    });
    sorties.length = 0;
    relief(deck ? undefined : city.pulse, t, steady, (index, slot, pose, damage) => {
      poses.set(reliefSlots[slot]!.id, pose);
      if (!visible(city.parts[index]!, pose, cam, aspect, tan)) return;
      const id = city.parts.length + 1 + slot;
      model(id, pose, city.parts[index]!.keelScale);
      // The affine transform consumes only xyz. Its spare bottom right
      // value labels the damaged shuttle without modifying the source hull.
      if (damage > 0) transforms[id * 16 + 15] = -damage;
      sorties.push(index, id);
    });
    params.fill(0);
    params.set([
      ...cam.eye,
      t,
      ...cam.right,
      aspect,
      ...cam.up,
      tan,
      ...cam.front,
      night,
      Number(steady),
      transfer,
      cam.figure?.formed ?? 0,
      cam.figure?.energy ?? 0,
    ]);
    if (cam.figure)
      device.queue.copyExternalImageToTexture(
        { source: cam.figure.portrait },
        { texture: commander, premultipliedAlpha: true },
        [48, 64],
      );
    params.set([...(cam.figure?.at ?? [0, 0, 0]), cam.blink ?? 0], 148);
    if (t >= 52.5) (deck?.lights ?? lights)(params, poses, cam);
    const drops = weather(params, deck ? undefined : city.pulse, t, steady);
    if (deck) params.set(deck.sky, 156);
    const batch = cards(cam, t, poses, speaker, layers(figures), aspect, conversationStart, crowd, steady, !!deck);
    device.queue.writeBuffer(view, 0, params);
    device.queue.writeBuffer(models, 0, transforms);
    if (batch.data.length) device.queue.writeBuffer(flat, 0, batch.data);
    const encoder = device.createCommandEncoder();
    // One local depth map for animated geometry and cutouts.
    if (t >= 52.5) {
      const pass = encoder.beginRenderPass({
        ...timing(stamps),
        colorAttachments: [],
        depthStencilAttachment: { view: actorShade, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' },
      });
      pass.setPipeline(bodies);
      pass.setBindGroup(0, casters);
      pass.setVertexBuffer(0, mesh);
      if (!deck) for (const { first, count } of moving) pass.draw(count, 1, first);
      if (batch.solid > batch.cut) {
        pass.setVertexBuffer(0, flat);
        pass.draw(batch.solid - batch.cut, 1, batch.cut);
      }
      pass.end();
    }
    const colour = (tex: GPUTexture): GPURenderPassColorAttachment => ({
      view: tex.createView(),
      loadOp: 'clear',
      storeOp: 'store',
      clearValue: [0, 0, 0, 1],
    });
    const pass = encoder.beginRenderPass({
      ...timing(stamps),
      colorAttachments: [{ ...colour(buffers.samples), resolveTarget: buffers.scene.createView(), storeOp: 'discard' }],
      depthStencilAttachment: {
        view: buffers.z.createView(),
        depthClearValue: 0,
        depthLoadOp: 'clear',
        depthStoreOp: clouded ? 'store' : 'discard',
      },
    });
    pass.setPipeline(opaque);
    pass.setBindGroup(0, surfaces[0]!);
    pass.setVertexBuffer(0, cabin?.mesh ?? mesh);
    if (deck) pass.draw(deck.vertices.length / 12);
    for (const i of draws) {
      const part = city.parts[i]!;
      pass.draw(part.count, 1, part.first, i + 1);
    }
    for (let i = 0; i < sorties.length; i += 2) {
      const part = city.parts[sorties[i]!]!;
      pass.draw(part.count, 1, part.first, sorties[i + 1]);
    }
    // Local three-dimensional fittings and moving district geometry use the
    // same depth, lettering atlas and light pass as the surrounding district.
    if (extra?.length) {
      if (!detail || detail.size < extra.byteLength) {
        detail?.destroy();
        detail = pack(2 ** Math.ceil(Math.log2(extra.byteLength)), buffersFlag.vertex);
      }
      // The editor and the escort watch both replace their immutable mesh
      // only on change. Keep one upload while the player walks around it.
      if (uploaded !== extra) {
        device.queue.writeBuffer(detail, 0, extra);
        uploaded = extra;
      }
      pass.setVertexBuffer(0, detail);
      pass.draw(extra.length / 12);
    }
    pass.setVertexBuffer(0, flat);
    if (batch.solid) pass.draw(batch.solid);
    // At the farthest depth, so it is shaded only where no part of the city stands.
    pass.setPipeline(sky);
    pass.setBindGroup(0, background);
    pass.draw(3);
    if (batch.shadow > batch.solid) {
      pass.setPipeline(alpha);
      pass.setBindGroup(0, surfaces[1]!);
      pass.draw(batch.shadow - batch.solid, 1, batch.solid);
    }
    if (batch.total > batch.shadow) {
      pass.setPipeline(add);
      pass.setBindGroup(0, surfaces[2]!);
      pass.draw(batch.total - batch.shadow, 1, batch.shadow);
    }
    if (drops) {
      pass.setPipeline(rain);
      pass.setBindGroup(0, rainBinding);
      pass.draw(6, drops);
    }
    pass.end();
    const post = encoder.beginRenderPass({ ...timing(stamps), colorAttachments: [colour(target)] });
    post.setPipeline(finish);
    post.setBindGroup(0, clouded ? buffers.clouded : buffers.clear);
    post.draw(3);
    post.end();
    device.queue.submit([encoder.finish()]);
  }
  // Refresh the smaller copies only on a new sheet, before the next frame samples it.
  const rebake = (sheet: GPUTexture) => {
    const encoder = device.createCommandEncoder();
    mipmaps(encoder, sheet);
    device.queue.submit([encoder.finish()]);
  };
  let lastNames = nameRows([]);
  function engrave(names: readonly string[]) {
    const visible = nameRows(names);
    let painted = false;
    for (const [i, title] of visible.entries()) {
      if (lastNames[i] === title) continue;
      const cell = city.tex['lettering.REMEMBRANCE 0' + i];
      if (!cell) continue;
      const [x, y, w, h] = cell;
      const panel = new OffscreenCanvas(w, h);
      engraveRow(panel.getContext('2d')!, i, title, w, h);
      painted = true;
      device.queue.copyExternalImageToTexture(
        { source: panel },
        { texture: surfaceArt, origin: [x, y], premultipliedAlpha: true },
        [w, h],
      );
    }
    if (painted) rebake(surfaceArt);
    lastNames = visible;
  }
  const exhibit = (samples: CounterArt) => {
    refreshDisplays(device.queue, surfaceArt, city.tex, samples);
    rebake(surfaceArt);
  };
  return {
    city,
    draw,
    release,
    exhibit,
    engrave,
    fitCarrier: carrierAtlas(device.queue, materials, rebake),
    sight: courtSight(city, chunks),
  };
}
