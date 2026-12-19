import { sprites } from './raumCards.ts';
import { cityAssets, localPoint, motion, rest, visible } from './raumData.ts';
import { basis, diff, scaled, type Pose, type View } from './raumPath.ts';
import { RAUM_LENS, RAUM_SCENE } from './raumShaders.ts';
import { BUFFER_USAGE as buffersFlag, TEXTURE_USAGE as textureFlag } from './usage.ts';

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
const depth: GPUDepthStencilState = { format: depthFormat, depthCompare: 'greater-equal', depthWriteEnabled: true };
const ink: GPUBlendState = {
  color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
  alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
};
const light: GPUBlendState = {
  color: { srcFactor: 'one', dstFactor: 'one' },
  alpha: { srcFactor: 'zero', dstFactor: 'one' },
};

export async function raumDraw(device: GPUDevice) {
  const lens = device.createShaderModule({ code: RAUM_LENS });
  const scene = device.createShaderModule({ code: RAUM_SCENE });
  const pipeline = (desc: Omit<GPURenderPipelineDescriptor, 'layout'>) =>
    device.createRenderPipelineAsync({ ...desc, layout: 'auto' });
  const screen = (entryPoint: string, withDepth: boolean) =>
    pipeline({
      vertex: { module: lens, entryPoint: 'cover' },
      fragment: { module: lens, entryPoint, targets: [{ format }] },
      ...(withDepth ? { depthStencil: { ...depth, depthCompare: 'always', depthWriteEnabled: false } } : {}),
    });
  const surface = (blend?: GPUBlendState) =>
    pipeline({
      vertex: { module: scene, entryPoint: 'place', buffers: [vertex] },
      fragment: { module: scene, entryPoint: 'colour', targets: [blend ? { format, blend } : { format }] },
      depthStencil: { ...depth, depthWriteEnabled: !blend },
    });
  const [art, sky, finish, opaque, alpha, add, sun] = await Promise.all([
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
  ]);
  const city = art.city;
  const cards = sprites(city, art.actors.width, art.actors.height);
  const upload = (bitmap: ImageBitmap) => {
    const size = [bitmap.width, bitmap.height];
    const texture = device.createTexture({
      size,
      format,
      usage: textureFlag.textureBinding | textureFlag.copyDestination | textureFlag.renderAttachment,
    });
    device.queue.copyExternalImageToTexture({ source: bitmap }, { texture }, size);
    bitmap.close();
    return texture.createView();
  };
  const pack = (size: number, usage: number) =>
    device.createBuffer({ size, usage: usage | buffersFlag.copyDestination });
  const params = new Float32Array(152),
    transforms = new Float32Array((city.parts.length + 1) * 16);
  const view = pack(params.byteLength, buffersFlag.uniform),
    models = pack(transforms.byteLength, 0x80);
  const mesh = pack(art.vertices.byteLength, buffersFlag.vertex),
    flat = pack(5000 * 6 * 48, buffersFlag.vertex);
  device.queue.writeBuffer(mesh, 0, art.vertices);
  const commander = device.createTexture({
    size: [48, 64],
    format,
    usage: textureFlag.textureBinding | textureFlag.copyDestination | textureFlag.renderAttachment,
  });
  const atlas = upload(art.atlas),
    actors = upload(art.actors),
    tiles = upload(art.materials),
    stars = upload(art.sky);
  const texture = (width: number, height: number, fmt: GPUTextureFormat) =>
    device.createTexture({
      size: [width, height],
      format: fmt,
      usage: textureFlag.textureBinding | textureFlag.renderAttachment,
    });
  const shade = texture(2048, 2048, depthFormat).createView();
  const bake = device.createCommandEncoder();
  const cast = bake.beginRenderPass({
    colorAttachments: [],
    depthStencilAttachment: { view: shade, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' },
  });
  cast.setPipeline(sun);
  cast.setVertexBuffer(0, mesh);
  for (const part of city.parts)
    if (!part.track.length && part.id !== 'Iron Vow' && part.max[1] < 85) cast.draw(part.count, 1, part.first);
  cast.end();
  device.queue.submit([bake.finish()]);
  const bind = (pipe: GPURenderPipeline, ...resources: GPUBindingResource[]) =>
    device.createBindGroup({
      layout: pipe.getBindGroupLayout(0),
      entries: resources.map((resource, binding) => ({ binding, resource })),
    });
  const smooth = device.createSampler({
    minFilter: 'linear',
    magFilter: 'linear',
    addressModeU: 'repeat',
    addressModeV: 'repeat',
  });
  const base = [{ buffer: view }, stars, smooth];
  const background = bind(sky, ...base);
  const surfaces = [opaque, alpha, add].map((pipe) =>
    bind(
      pipe,
      { buffer: view },
      { buffer: models },
      atlas,
      actors,
      tiles,
      device.createSampler(),
      shade,
      device.createSampler({ compare: 'less-equal', minFilter: 'linear', magFilter: 'linear' }),
      commander.createView(),
    ),
  );
  let targets: { scene: GPUTexture; z: GPUTexture; post: GPUBindGroup } | undefined;
  function fit(w: number, h: number) {
    if (!targets || targets.scene.width !== w || targets.scene.height !== h) {
      targets?.scene.destroy();
      targets?.z.destroy();
      const scene = texture(w, h, format);
      const z = texture(w, h, depthFormat);
      targets = { scene, z, post: bind(finish, ...base, scene.createView(), z.createView()) };
    }
    return targets;
  }
  function model(i: number, pose: Pose) {
    const [x, y, z] = basis(pose[3], pose[4], pose[5]);
    transforms.set([...x, 0, ...y, 0, ...z, 0, pose[0], pose[1], pose[2], 1], i * 16);
  }
  model(0, rest);
  function draw(
    target: GPUTexture,
    t: number,
    cam: View,
    transfer: number,
    steady: boolean,
    speaker: string,
    night: number,
  ) {
    const aspect = target.width / target.height,
      tan = Math.tan(cam.fov * 0.5) * Math.max(1, 16 / 9 / aspect);
    const buffers = fit(target.width, target.height);
    const poses = new Map<string, Pose>();
    const draws: number[] = [];
    city.parts.forEach((part, i) => {
      const pose = motion(part, t, cam);
      if (!pose || !visible(part, pose, cam, aspect, tan)) return;
      poses.set(part.id, pose);
      draws.push(i);
      model(i + 1, pose);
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
      device.queue.copyExternalImageToTexture({ source: cam.figure.portrait }, { texture: commander }, [48, 64]);
    params.set([...(cam.figure?.at ?? [0, 0, 0]), cam.blink ?? 0], 148);
    if (t >= 52.5) {
      const lamps = city.lights
        .flatMap(([pos, radius, colourRGB, gain, id]) => {
          const point = localPoint(poses, pos, id);
          return point ? [{ point, radius, colourRGB, gain, d: Math.hypot(...diff(point, cam.eye)) - radius }] : [];
        })
        .sort((a, b) => a.d - b.d);
      lamps
        .slice(0, 16)
        .forEach(({ point, radius, colourRGB, gain }, i) =>
          params.set([...point, 1 / (radius * radius), ...scaled(colourRGB, gain * 2.14), 1], 20 + i * 8),
        );
    }
    const batch = cards(cam, t, poses, speaker);
    device.queue.writeBuffer(view, 0, params);
    device.queue.writeBuffer(models, 0, transforms);
    if (batch.data.length) device.queue.writeBuffer(flat, 0, batch.data);
    const encoder = device.createCommandEncoder();
    const colour = (tex: GPUTexture): GPURenderPassColorAttachment => ({
      view: tex.createView(),
      loadOp: 'clear',
      storeOp: 'store',
      clearValue: [0, 0, 0, 1],
    });
    const pass = encoder.beginRenderPass({
      colorAttachments: [colour(buffers.scene)],
      depthStencilAttachment: {
        view: buffers.z.createView(),
        depthClearValue: 0,
        depthLoadOp: 'clear',
        depthStoreOp: 'store',
      },
    });
    pass.setPipeline(sky);
    pass.setBindGroup(0, background);
    pass.draw(3);
    pass.setPipeline(opaque);
    pass.setBindGroup(0, surfaces[0]!);
    pass.setVertexBuffer(0, mesh);
    for (const i of draws) {
      const part = city.parts[i]!;
      pass.draw(part.count, 1, part.first, i + 1);
    }
    pass.setVertexBuffer(0, flat);
    if (batch.solid) pass.draw(batch.solid);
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
    pass.end();
    const post = encoder.beginRenderPass({ colorAttachments: [colour(target)] });
    post.setPipeline(finish);
    post.setBindGroup(0, buffers.post);
    post.draw(3);
    post.end();
    device.queue.submit([encoder.finish()]);
  }
  return { city, draw };
}
