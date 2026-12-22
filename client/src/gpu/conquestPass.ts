import { chartGlass, upload, worldAtlas } from './conquestAtlas.ts';
import { WORLDS } from './conquestWorlds.ts';
import { SUN } from './conquestSun.ts';
import { levels, mipmapper } from './mipmaps.ts';
import { SURFACE } from './surface.ts';
import { BUFFER_USAGE, TEXTURE_USAGE } from './usage.ts';
import type { View } from '../platform/messages.ts';

export const CONQUEST = /* wgsl */ `
${WORLDS}
${SUN}
${SURFACE}
struct ObjectData {
  info: vec4f,
  extra: vec4f,
}
@group(0) @binding(0) var<uniform> objects: array<ObjectData, 128>;
@group(0) @binding(1) var atlas: texture_2d<f32>;
@group(0) @binding(3) var smoothGlyph: sampler;

struct Pixel {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
  @location(1) tint: vec4f,
  @location(2) @interpolate(flat) mode: u32,
}
@vertex fn vertex(@location(0) xy: vec2f, @location(1) uv: vec2f, @location(2) tint: vec4f, @location(3) mode: u32) -> Pixel {
  return Pixel(vec4f(xy * objects[0].info.xy + vec2f(-1,1),0,1), uv, tint, mode);
}
fn grain(p: vec2f) -> f32 {
  var v = vec3f(p.xyx) * vec3f(0.1031,0.1030,0.0973);
  v = fract(v);
  v += dot(v, v.yzx + 33.33);
  return fract((v.x + v.y) * v.z);
}
fn fog(p:vec2f) -> f32 {
  let base = floor(p);
  let f = smoothstep(vec2f(0),vec2f(1),fract(p));
  return mix(mix(grain(base),grain(base+vec2f(1,0)),f.x),mix(grain(base+vec2f(0,1)),grain(base+vec2f(1)),f.x),f.y);
}
fn dust(coord:vec2f) -> vec3f {
  let xy = floor(coord * 0.5);
  let uv = xy * 2.0 / objects[0].extra.xy + objects[0].extra.zw;
  let cloud = fog(uv*4.6)*0.48 + fog(uv*9.7)*0.28 + fog(uv*23.1)*0.16 + fog(uv*53.0)*0.08;
  let lane = uv.y-0.83+0.57*uv.x+(cloud-0.5)*0.65;
  let veil = saturate(1.0-length(uv-0.5));
  let nebula = exp(-lane*lane*36.0)*pow(saturate(0.06+1.46*cloud),3.0);
  let color = mix(vec3f(0.074,0.24,0.37),vec3f(0.51,0.21,0.07),saturate(0.59-uv.x*1.54));
  let light = grain(xy);
  let stars = max(0.0,(light-0.955)*22.0);
  return vec3f(0.006,0.021,0.034) + vec3f(0.018,0.059,0.1)*veil + nebula*color + vec3f(0.68,0.84,1)*pow(stars,4.0)*0.76 + 0.011*light;
}
@fragment fn pixel(input: Pixel) -> @location(0) vec4f {
  let mode = input.mode;
  let uv = input.uv;
  let tint = input.tint;
  // Read here, where every pixel of the quad still runs: a branch below may leave its neighbours out.
  let pixelSpan = fwidth(uv);
  let across = dpdx(uv);
  let down = dpdy(uv);
  let at = input.pos.xy*objects[0].info.z;
  if(mode == 0u){return tint;}
  if(mode <= 2u){
    let grid = select(1.0,0.80,(i32(at.y) & 3) == 0);
    var base = tint.rgb * grid + (grain(floor(at))-.48)*0.055;
    if(mode == 2u && (i32(at.x+at.y) % 9) < 2){base += vec3f(.119,.064,.044);}
    return vec4f(base,tint.a);
  }
  let sheet = vec2f(textureDimensions(atlas));
  let ink = surfaceAt(atlas,smoothGlyph,uv/sheet,across/sheet,down/sheet,vec4f(0.,0.,sheet));
  if(mode == 3u){return vec4f(ink.rgb/max(ink.a,.001),ink.a)*tint;}
  if(mode == 4u){return vec4f(tint.rgb,tint.a * ink.a);}
  if(mode == 5u){return vec4f(tint.rgb,tint.a*saturate(.5+(1.-length(uv))/max(pixelSpan.x,pixelSpan.y)));}
  if(mode == 6u){let strength = saturate(1.0-length(uv));return vec4f(tint.rgb,tint.a*strength*strength);}
  if(mode == 7u){return vec4f(dust(at),1.0);}
  if(mode == 8u){return vec4f(tint.rgb,tint.a*saturate(uv.x-abs(uv.y)));}
  // The herald strip from the inventory fades into the gap between controls.
  if(mode == 9u){
    let frame = objects[u32(objects[0].info.w)].info;
    let pos = (uv-frame.xy)/frame.zw;
    let fade = smoothstep(.36,.56,pos.x)*(1.-smoothstep(.97,1.,pos.x)) *
               smoothstep(0.,.06,min(pos.y,1.-pos.y));
    return vec4f(ink.rgb/max(ink.a,.001),ink.a*fade);
  }
  let obj=objects[mode-16u];
  if(obj.info.x < 0.0){return drawSun(uv,vec4f(-1.0-obj.info.x,obj.info.yzw));}
  return drawWorld(uv,obj.info,obj.extra);
}
`;

export interface Span {
  start: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

// A single ordered pass for the entire chart. Changing the scissor does not re-upload the vertices.
export class ConquestPass {
  private readonly device: GPUDevice;
  private readonly pipeline: GPURenderPipeline;
  private readonly binding: GPUBindGroup;
  private readonly objects: GPUBuffer;
  private readonly sprites: GPUTexture;
  private readonly copies: Awaited<ReturnType<typeof mipmapper>>;
  /** The chart on the bridge's table, with smaller copies: it is seen from across the room. */
  readonly screen: GPUTexture;
  private vertices?: GPUBuffer;
  static async create(device: GPUDevice, format: GPUTextureFormat, atlas: ImageBitmap) {
    const module = device.createShaderModule({ code: CONQUEST });
    const [worlds, sprites, copies, pipeline] = await Promise.all([
      worldAtlas(device),
      upload(device, atlas),
      mipmapper(device, format),
      device.createRenderPipelineAsync({
        layout: 'auto',
        vertex: {
          module,
          entryPoint: 'vertex',
          buffers: [
            {
              arrayStride: 24,
              attributes: [
                { shaderLocation: 0, format: 'float32x2', offset: 0 },
                { shaderLocation: 1, format: 'float32x2', offset: 8 },
                { shaderLocation: 2, format: 'unorm8x4', offset: 16 },
                { shaderLocation: 3, format: 'uint32', offset: 20 },
              ],
            },
          ],
        },
        fragment: {
          module,
          entryPoint: 'pixel',
          targets: [
            {
              format,
              blend: {
                color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
                alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
              },
            },
          ],
        },
      }),
    ]);
    return new ConquestPass(device, pipeline, format, sprites, worlds, copies);
  }
  private constructor(
    device: GPUDevice,
    pipeline: GPURenderPipeline,
    format: GPUTextureFormat,
    sprites: GPUTexture,
    worlds: GPUTexture,
    copies: Awaited<ReturnType<typeof mipmapper>>,
  ) {
    this.device = device;
    this.copies = copies;
    this.pipeline = pipeline;
    this.objects = device.createBuffer({ size: 4096, usage: BUFFER_USAGE.uniform | BUFFER_USAGE.copyDestination });
    this.sprites = sprites;
    this.screen = device.createTexture({
      size: [768, 480],
      mipLevelCount: levels(768, 480),
      format,
      usage: TEXTURE_USAGE.renderAttachment | TEXTURE_USAGE.textureBinding,
    });
    this.binding = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.objects } },
        { binding: 1, resource: this.sprites.createView() },
        { binding: 2, resource: worlds.createView() },
        { binding: 3, resource: device.createSampler({ magFilter: 'linear', minFilter: 'linear' }) },
      ],
    });
  }
  draw(
    target: GPUTexture,
    size: View,
    vertices: Float32Array<ArrayBuffer>,
    count: number,
    objects: Float32Array<ArrayBuffer>,
    spans: readonly Span[],
    timestamps?: GPURenderPassTimestampWrites,
    overlay = false,
  ) {
    if (!this.vertices || this.vertices.size < vertices.byteLength) {
      this.vertices?.destroy();
      this.vertices = this.device.createBuffer({
        size: vertices.byteLength,
        usage: BUFFER_USAGE.vertex | BUFFER_USAGE.copyDestination,
      });
    }
    this.device.queue.writeBuffer(this.vertices, 0, vertices, 0, count * 6);
    this.device.queue.writeBuffer(this.objects, 0, objects);
    const encoder = this.device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: target.createView({ mipLevelCount: 1 }),
          clearValue: [0, 0, 0, 1],
          loadOp: overlay ? 'load' : 'clear',
          storeOp: 'store',
        },
      ],
      ...(timestamps && { timestampWrites: timestamps }),
    });
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.binding);
    pass.setVertexBuffer(0, this.vertices);
    const scale = (x: number, max: number) => Math.max(0, Math.min(max, Math.round(x * size.ratio)));
    spans.forEach(({ x, y, w, h, start }, index) => {
      const end = spans[index + 1]?.start ?? count;
      if (end <= start) return;
      const left = scale(x, size.width),
        top = scale(y, size.height),
        width = scale(x + w, size.width) - left,
        height = scale(y + h, size.height) - top;
      if (width <= 0 || height <= 0) return;
      pass.setScissorRect(left, top, width, height);
      pass.draw(end - start, 1, start);
    });
    pass.end();
    if (target === this.screen) this.copies(encoder, target);
    this.device.queue.submit([encoder.finish()]);
    if (target === this.screen) chartGlass.set(this.device, this.screen);
  }
  destroy() {
    this.vertices?.destroy();
    this.objects.destroy();
    if (chartGlass.get(this.device) === this.screen) chartGlass.delete(this.device);
    this.screen.destroy();
    this.sprites.destroy();
  }
}
