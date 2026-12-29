import { chartGlass, upload, worldAtlas } from './conquestAtlas.ts';
import { WORLDS } from './conquestWorlds.ts';
import { SUN } from './conquestSun.ts';
import { levels, mipmapper } from './mipmaps.ts';
import { SURFACE } from './surface.ts';
import { BUFFER_USAGE, TEXTURE_USAGE } from './usage.ts';
import type { View } from '../platform/messages.ts';

/** The most globes, stars and strips of the art one frame has: two whole views of a tall 4K screen, as one sweeps over
 *  the other. */
export const BODIES = 256;
export const CONQUEST = /* wgsl */ `
${WORLDS}
${SUN}
${SURFACE}
struct ObjectData {
  info: vec4f,
  extra: vec4f,
}
@group(0) @binding(0) var<uniform> objects: array<ObjectData, ${BODIES}>;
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
// The glass darkens behind the map and lets more of the room through at the
// shoulders and lower edge. Use the chart's own UVs so the field stays centred
// when a notch or the inspection panel shifts the viewport.
fn dust(uv: vec2f) -> vec4f {
  let size = objects[0].extra.xy;
  let shifted = uv + objects[0].extra.zw;
  let stars = grain(floor(uv * size * .5));
  let point = smoothstep(.992, 1., stars);
  let cloud = fog(shifted * 5.1) * .62 + fog(shifted * 13.7) * .38;
  let lane = shifted.y - .83 + .57 * shifted.x + (cloud - .5) * .6;
  let veil = (1. - smoothstep(.0,.25,abs(lane))) * cloud * cloud;
  let axis = (uv - vec2f(.5,.44)) * vec2f(1.83,1.65);
  let centre = 1. - smoothstep(.39,1.1,length(axis));
  let haze = vec3f(.008,.026,.047) + vec3f(.007,.056,.084) * (centre * .5 + veil);
  let ink = haze + vec3f(.46,.81,1.) * (.25 + veil) * point + .009 * stars;
  let opacity = .68 + .24 * centre - .17 * smoothstep(.72,.98,uv.y);
  return vec4f(ink,opacity);
}
// Most of the light is unsized stardust. The few stars bright enough to resolve
// have a subpixel core and a wider halo. Keep them fixed while the haze drifts
// with the heading, so a drag cannot be confused with a moving marker.
fn chartStars(pixel: vec2f, density: f32) -> vec3f {
  let pin = grain(floor(pixel));
  let small = smoothstep(.997 - .006 * density, 1., pin) * (.21 + .31 * density);
  let ice = vec3f(.61,.81,1.);
  let cell = floor(pixel / 46.);
  let seed = grain(cell + vec2f(50.6,6.2));
  if (seed < .61) { return ice * small; }
  let shift = vec2f(grain(cell + 37.),grain(cell - 12.));
  let gap = abs(pixel - cell * 46. - (9. + 28. * shift));
  let dist = dot(gap,gap);
  if (dist > 78.) { return ice * small; }
  let strength = (seed - .61) / .39;
  let star = mix(ice,vec3f(1.,.81,.56),smoothstep(.63,.94,shift.x));
  let core = 1. - smoothstep(.02,.63 + strength,dist);
  let halo = .19 * exp(-.107 * dist);
  let flare = saturate((strength - .79) * 4.7) * exp(-min(gap.x,gap.y)*3.2 - dist*.054);
  return ice * small + star * (core + halo + .54 * flare) * (.37 + .78 * strength);
}

// A pair of trailing arms seen obliquely, with dark dust lanes cut out of
// them. The finer clouds live in the disc plane, not screen coordinates.
fn andromeda(uv: vec2f, sector: f32) -> vec4f {
  let size = objects[0].extra.xy;
  let view = uv - .5;
  let norm = max(size.y,size.x*.61);
  let pos = view * size / norm;
  let plane = vec2f(.973*pos.x-.23*pos.y, (.23*pos.x+.973*pos.y)*1.86);
  let drift = objects[0].extra.zw;
  let disc = mix(plane,plane*.72 + vec2f(.56,-.23),sector) + drift*.36;
  let dist = length(disc);
  let axes = mat2x2f(1.73,1.34,-1.34,1.73);
  let coarse = disc*6.1 + vec2f(8.7,25.2) + drift;
  let fine = axes * coarse;
  let lace = axes * fine;
  let nudge = fog(coarse) - .5;
  let thread = fog(fine)*.48 + fog(lace)*.33 + fog(axes*lace)*.19;
  let twist = 3.17 * log2(1. + dist * 2.65) + .45 + nudge*.54 + thread*.26;
  let lane = dot(vec2f(cos(twist),sin(twist)),disc) / (.044 + dist);
  let crossing = abs(lane);
  let arm = 1. - smoothstep(.05,.64,crossing);
  let dustLane = 1. - .71 * (1. - smoothstep(.012,.12,abs(crossing - .13 + .09*nudge)));
  let gradient = saturate(.52 + nudge + (thread - .5)*1.39);
  let clouds = gradient * (.55 + .8 * thread);
  let envelope = 1. - smoothstep(.23,1.02,dist);
  let ridges = (.19 + arm) * dustLane * clouds * envelope;
  let center = exp(-dist*7.9);
  let nucleus = exp(-dist*29.);
  let color = mix(vec3f(.079,.26,.46),vec3f(.82,.48,.23),saturate(center*1.6 + .19*gradient));
  let glow = center*vec3f(.49,.29,.126) + nucleus*vec3f(.87,.66,.38);
  let ambient = vec3f(.008,.02,.047) + vec3f(.005,.036,.061) * (.48 + clouds + .63 * envelope);
  let vignette = smoothstep(.32,.69,length(view));
  let stars = chartStars(uv * size,saturate(.23 + 1.35*ridges + .6*center));
  let mist = color * ridges + glow * (.54 + .66*clouds);
  let sky = ambient + mist * mix(.91,.64,sector) + stars;
  let ink = sky * (1. - .64*vignette) + .011*grain(floor(uv * size) + 214.);
  let dim = smoothstep(.7,1.,uv.y) * (1. - vignette);
  return vec4f(ink,mix(.925,.89,sector) - .086*vignette - .14*dim);
}

// At orbit the ship's own sky is the backdrop. Tint the forward windows and
// fall away towards the emitter instead of projecting stars over the glass.
fn orbitalGlass(uv: vec2f) -> vec4f {
  let rim = smoothstep(.29,.71,length(uv-.5));
  let sky = 1. - smoothstep(.25,.73,uv.y);
  let glow = vec3f(.013,.087,.151) * (1. - rim) * (.31 + .48*sky);
  let ink = vec3f(.004,.012,.027) + glow + grain(floor(uv * objects[0].extra.xy))*.009;
  return vec4f(ink,.32 + .22*sky + .30*rim);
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
  if(mode == 7u){return dust(uv);}
  if(mode == 10u || mode == 11u){return andromeda(uv,select(0.,1.,mode == 11u));}
  if(mode == 12u){return orbitalGlass(uv);}
  if(mode == 13u){
    let deep = andromeda(uv,tint.r);
    let orbit = orbitalGlass(uv);
    let opacity = mix(deep.a,orbit.a,tint.g);
    return vec4f(mix(deep.rgb*deep.a,orbit.rgb*orbit.a,tint.g)/max(opacity,.001),opacity);
  }
  let sheet = vec2f(textureDimensions(atlas));
  let ink = surfaceAt(atlas,smoothGlyph,uv/sheet,across/sheet,down/sheet,vec4f(0.,0.,sheet));
  if(mode == 3u){return vec4f(ink.rgb/max(ink.a,.001),ink.a)*tint;}
  if(mode == 4u){return vec4f(tint.rgb,tint.a * ink.a);}
  if(mode == 5u){return vec4f(tint.rgb,tint.a*saturate(.5+(1.-length(uv))/max(pixelSpan.x,pixelSpan.y)));}
  if(mode == 6u){let strength = saturate(1.0-length(uv));return vec4f(tint.rgb,tint.a*strength*strength);}
  if(mode == 8u){return vec4f(tint.rgb,tint.a*saturate(uv.x-abs(uv.y)));}
  // The herald strip from the inventory fades into the gap between controls.
  if(mode == 9u){
    let frame = objects[u32(objects[0].info.w)].info;
    let pos = (uv-frame.xy)/frame.zw;
    let fade = smoothstep(.36,.56,pos.x)*(1.-smoothstep(.97,1.,pos.x)) *
               smoothstep(0.,.06,min(pos.y,1.-pos.y));
    return vec4f(ink.rgb/max(ink.a,.001),ink.a*fade*tint.a);
  }
  let obj=objects[mode-16u];
  var body: vec4f;
  if(obj.info.x < 0.0){body=drawSun(uv,vec4f(-1.0-obj.info.x,obj.info.yzw));}
  else {body=drawWorld(uv,obj.info,obj.extra);}
  return vec4f(body.rgb,body.a*tint.a);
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
    this.objects = device.createBuffer({
      size: BODIES * 32,
      usage: BUFFER_USAGE.uniform | BUFFER_USAGE.copyDestination,
    });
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
          // Glass is opaque. The moving projection accumulates premultiplied
          // colour over transparent black, and the settled view loads the deck.
          clearValue: [0, 0, 0, target === this.screen ? 1 : 0],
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
