// The outdoor survey reuses its immutable terrain and object buffers. The sun pass
// stays fixed to the world grid while the eye moves. A new window shifts by whole
// texels, so a stationary fence never slides across its shadow.
import { SHADER_STAGE, TEXTURE_USAGE } from '../../gpu/usage.ts';
import { type Stamps, timing } from '../../gpu/gpuTimer.ts';
import { FRAME } from './frameUniform.ts';
import { crownPitch, LEAF } from './foliage.ts';
import type { Camera, Picture } from './g.ts';
import { type Corners, drawFaces, drawFrom } from './corners.ts';
import { type Piece, within } from './pieces.ts';
import { RAUM_MOON } from '../../platform/skyCatalog.ts';

const fullSize = 2048;
const radius = 160;
const stride = 20;
const light = RAUM_MOON.sun;
export const sunSlope = [light[0] / 0.84, light[2] / 0.84] as const;
// A broad overhead fill with the azimuth of the system sun keeps the relief
// readable on backlit slopes. Compress the projected height at a low sun angle.
/** How much sun a face with this outward normal can take, before anything stands in its way: 0 turned away, 1 full. */
export function sunward(nx: number, ny: number, nz: number): number {
  const [sx, sz] = sunSlope;
  const t = Math.min(1, Math.max(0, ((nx * sx + ny + nz * sz) / Math.hypot(sx, 1, sz) + 0.06) / 0.4));
  return t * t * (3 - 2 * t);
}
const transform = /* wgsl */ `
fn castSlope()->vec2f {
 let fixedSlope=vec2f(${light[0].toFixed(9)},${light[2].toFixed(9)})/.84;
 return select(fixedSlope,frame.star.xz*frame.slope,frame.slope>0.);
}
fn sunUV(p:vec3f)->vec2f{return p.xz-p.y*castSlope();}
fn castDepth(p:vec3f)->f32{return (832.-p.y)/1024.;}
`;

export const receiveLight = /* wgsl */ `
${transform}
fn sunward(normal:vec3f)->f32{return smoothstep(-.06,.34,dot(normal,normalize(vec3f(castSlope().x,1.,castSlope().y))));}
@group(2) @binding(0) var shadows: texture_depth_2d;
@group(2) @binding(1) var shadowRead: sampler_comparison;
fn skyGap(p:vec3f)->f32{
  let uv=(sunUV(p)-vec2f(frame.sunX,frame.sunZ))/${radius * 2}.+.5;
  return textureSampleCompareLevel(shadows,shadowRead,uv,castDepth(p)-.00008);
}
fn contactLight(world:vec3f,eye:vec3f,faceUp:f32,span:f32)->f32 {
  let offset=sunUV(world)-sunUV(eye);
  let fade=(1.-smoothstep(93.,146.,max(abs(offset.x),abs(offset.y))))*
      (1.-smoothstep(119.,215.,distance(world,eye)));
  if(fade<=.001){return 1.;}
  let p=(sunUV(world)-vec2f(frame.sunX,frame.sunZ))/${radius * 2}.+.5;
  let bias=.083+.22*(1.-faceUp)+min(.48,span*.56);
  let z=castDepth(world)-bias/1024.;
  // A comparison sampler already filters four texels per call. Spend extra taps close to the eye.
  if(frame.visualTier<.5){return mix(1.,textureSampleCompareLevel(shadows,shadowRead,p,z),fade);}
  let k=.65/f32(textureDimensions(shadows).x);
  if(frame.visualTier<1.5){
    let axis=vec2f(k,k*.49);
    let pair=textureSampleCompareLevel(shadows,shadowRead,p+axis,z)
            +textureSampleCompareLevel(shadows,shadowRead,p-axis,z);
    return mix(1.,pair*.5,fade);
  }
  let lit=textureSampleCompareLevel(shadows,shadowRead,p+vec2f(k,k),z)
         +textureSampleCompareLevel(shadows,shadowRead,p+vec2f(k,-k),z)
         +textureSampleCompareLevel(shadows,shadowRead,p+vec2f(-k,k),z)
         +textureSampleCompareLevel(shadows,shadowRead,p-vec2f(k,k),z);
  return mix(1.,lit*.25,fade);
}
`;
// One comparison on nearby ground cover and actors. Tall trees themselves are in this atlas.
// A billboard turning to face the eye must never receive its own baked silhouette.
export const PROP_SHADE = /* wgsl */ `
   if(mode==2 && ((at.cell>0. && at.cell<=GROUND_CELLS) || pigment.x>=0.) && frame.visualTier>.5){
     let reach=select(31.,57.,frame.visualTier>1.5);
     if(dist<reach){
       let coveredSky=1.-skyGap(world+vec3f(0.,.17,0.));
       let under=coveredSky*(1.-smoothstep(.63*reach,reach,dist));
       let indirect=min(vec3f(1.),skylight/max(vec3f(.01),open));
       col*=mix(vec3f(1.),indirect,under*select(.67,.9,at.cell>0.));
     }
   }
`;
export const FIELD_CAST = /* wgsl */ `
${transform}${LEAF}
// Read the exact window sent for this frame rather than rounding a
// second time in f32 on the edge of a shadow cell.
${FRAME}
@group(1) @binding(0) var picture:texture_2d<f32>;
@group(1) @binding(1) var filtered:sampler;
struct Caster { @builtin(position) p:vec4f, @location(0) st:vec2f, @location(1) @interpolate(flat) tree:f32 }
fn projected(p:vec3f)->vec4f{
   let pos=(sunUV(p)-vec2f(frame.sunX,frame.sunZ))*vec2f(1.,-1.)/${radius}.;
   return vec4f(pos,castDepth(p),1.);
}
@vertex fn solid(@location(0) pos:vec3f)->@builtin(position) vec4f {
  return projected(pos);
}
@vertex fn canopy(@location(0) pos:vec3f,@location(1) scale:vec3f,@location(2) uv:vec2f)->Caster {
  let tangent=normalize(vec2f(-castSlope().y,castSlope().x));
  let slot=floor(uv.x*.5);
  // Fine plants use short contact shadows. A frozen sun map outlives their draw distance.
  if(scale.y<0. && slot>0. && slot<=GROUND_CELLS){return Caster(vec4f(0.,0.,2.,1.),vec2f(0.),0.);}
  let slope=select(0.,floor(uv.y*.5),scale.y<0.);
  let local=uv-2.*vec2f(slot,slope);
  let lateral=tangent*(local.x-.5)*scale.x;
  let h=abs(scale.y);
  let y=(1.-local.y)*h+seat(slope,lateral,h,local.y);
  let p=pos+vec3f(lateral.x,y,lateral.y);
  var st=local;
  let tree=scale.y<0. && slot>GROUND_CELLS;
  if(tree){st=crownAt(slot,local);}
  return Caster(projected(p),st,select(0.,slot,tree));
}
@fragment fn leaf(at:Caster){
  // Use the original gradients for the footprint. Pin both levels of the read inside this one tree.
  let dx=dpdx(at.st); let dy=dpdy(at.st);
  if(at.tree>0.){
    let size=vec2f(textureDimensions(picture));
    let span=max(length(dx*size),length(dy*size));
    let level=clamp(log2(max(1.,span)),0.,f32(textureNumLevels(picture)-1u));
    let inset=.5*exp2(ceil(level));
    let origin=crownOrigin(at.tree);
    let sampleAt=clamp(at.st*size,origin+inset,origin+${crownPitch}.-inset)/size;
    if(textureSampleLevel(picture,filtered,sampleAt,level).a<.47){discard;}
  }else if(textureSampleGrad(picture,filtered,at.st,dx,dy).a<.47){discard;}
}
`;

function slopeOf(c: Camera) {
  const a = c.solar;
  return a ? ([a.direction[0] * a.slope, a.direction[2] * a.slope] as const) : sunSlope;
}
export function lightWindow(c: Camera) {
  const [sx, sz] = slopeOf(c);
  const uv = (x: number, slope: number) => Math.floor((x - c.y * slope) / stride + 0.5);
  return [uv(c.x, sx) * stride, uv(c.z, sz) * stride] as const;
}
/** The planes the window lies between, as `sunUV` leans the world onto it. */
const windowSides = (c: Camera) => {
  const [u, v] = lightWindow(c),
    [sx, sz] = slopeOf(c),
    [lx, lz] = [-sx, -sz];
  return [
    [1, lx, 0, radius - u],
    [-1, -lx, 0, radius + u],
    [0, lz, 1, radius - v],
    [0, -lz, -1, radius + v],
  ] as const;
};
type Casters = {
  readonly pieces: readonly Piece[];
  readonly buffer: GPUBuffer | null;
  readonly corners?: Corners | undefined;
};
export async function fieldShadows(
  device: GPUDevice,
  frame: GPUBindGroupLayout,
  pictures: GPUBindGroupLayout,
  vertices: GPUVertexBufferLayout,
  stamps: Stamps,
) {
  const layout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: SHADER_STAGE.fragment, texture: { sampleType: 'depth' } },
      { binding: 1, visibility: SHADER_STAGE.fragment, sampler: { type: 'comparison' } },
    ],
  });
  function surface(size: number) {
    const atlas = device.createTexture({
      size: [size, size],
      format: 'depth32float',
      usage: TEXTURE_USAGE.textureBinding | TEXTURE_USAGE.renderAttachment,
    });
    const view = atlas.createView();
    const group = device.createBindGroup({
      layout,
      entries: [
        { binding: 0, resource: view },
        {
          binding: 1,
          resource: device.createSampler({ compare: 'less-equal', minFilter: 'linear', magFilter: 'linear' }),
        },
      ],
    });
    return { view, group, atlas, size };
  }
  let target: ReturnType<typeof surface> | undefined;
  const module = device.createShaderModule({ code: FIELD_CAST });
  const build = (leaves: boolean) =>
    device.createRenderPipelineAsync({
      layout: device.createPipelineLayout({ bindGroupLayouts: leaves ? [frame, pictures] : [frame] }),
      vertex: { module, entryPoint: leaves ? 'canopy' : 'solid', buffers: [vertices] },
      ...(leaves && { fragment: { module, entryPoint: 'leaf', targets: [] } }),
      primitive: { topology: 'triangle-list', cullMode: 'none' },
      depthStencil: {
        format: 'depth32float',
        depthWriteEnabled: true,
        depthCompare: 'less',
        depthBiasSlopeScale: 1.7,
        depthBias: 2,
        depthBiasClamp: 0.002,
      },
    });
  const [solid, leaf] = await Promise.all([build(false), build(true)]);
  let last = '';
  function bake(
    encoder: GPUCommandEncoder,
    c: Camera,
    globals: GPUBindGroup,
    items: Casters[],
    use: (p: Picture) => GPUBindGroup,
  ) {
    const stamp = c.atmosphere?.sunKey;
    if (!stamp) return;
    const width = c.economy ? 768 : fullSize;
    if (target?.size !== width) {
      target?.atlas.destroy();
      target = surface(width);
      last = '';
    }
    const view = target.view;
    const window = stamp + '/' + lightWindow(c).join() + '/' + (c.solar?.key ?? '');
    if (window === last) return;
    const pass = encoder.beginRenderPass({
      ...timing(stamps),
      colorAttachments: [],
      depthStencilAttachment: { view, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' },
    });
    pass.setBindGroup(0, globals);
    const sides = windowSides(c);
    for (const isLeaf of [false, true]) {
      pass.setPipeline(isLeaf ? leaf : solid);
      for (const b of items) {
        if (!b.buffer) continue;
        drawFrom(pass, b.buffer, b.corners);
        for (const piece of b.pieces) {
          if (!within(piece, sides)) continue;
          for (const s of piece.specs) {
            if (isLeaf ? s.mode !== 2 : s.mode !== 0 && s.mode !== 1) continue;
            if (isLeaf && s.tex) pass.setBindGroup(1, use(s.tex));
            drawFaces(pass, s.len, s.off, b.corners);
          }
        }
      }
    }
    pass.end();
    last = window;
  }
  return {
    get group() {
      // An indoor frame still needs a valid depth binding. Wait for the first
      // outdoor camera before choosing the shadow resolution.
      target ??= surface(1);
      return target.group;
    },
    layout,
    bake,
    release() {
      target?.atlas.destroy();
      target = undefined;
      last = '';
    },
  };
}
