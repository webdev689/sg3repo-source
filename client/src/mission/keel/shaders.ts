// The Keel's shaders, from ChatGPT's deck viewer (`gpuRenderer` in The Hollow Orbit's `assets/keel.js`), in WGSL; its
// surfaces read their atlas as every 3D scene's do (`surface.ts`). Two things move with the API the reference drew
// with. Its depth runs over [-w, w] and WebGPU's over [0, w], so the scene's depth is moved as its browsers move it.
// And it stores a picture bottom row first where WebGPU stores it top first: the scene is drawn upside down, so every
// pass before the composite stores what the reference stores, edges that fall on a pixel's centre break as they break
// there, and the atlas's derivatives are the reference's; the composite turns the picture upright.
import { HULL_PAINT } from '../../gpu/hullPaint.ts';
import { SLOTS, SURFACE } from '../../gpu/surface.ts';

/** The 13-tap Gaussian at quarter resolution as the reference pairs it for linear filtering: the centre's weight,
 *  then each pair's distance in texels and weight. */
export const GAUSSIAN = {
  centre: 0.1779452,
  pairs: [
    [1.426463, 0.2810811],
    [3.333731, 0.1097987],
    [5.252293, 0.0201476],
  ],
} as const;

/** The camera, and where on the picture a place in the ship falls, for all that is drawn into the scene's pass. */
export const DECK_VIEW = /* wgsl */ `
struct View {
  eye: vec3f,
  atmospheric: f32,
  rightDir: vec3f,
  lampRed: f32,
  upDir: vec3f,
  lampGreen: f32,
  forwardDir: vec3f,
  lampBlue: f32,
  focal: vec2f,
  gaps: vec2f,
}
@group(0) @binding(0) var<uniform> view: View;

fn clipOf(position: vec3f) -> vec4f {
  let n: f32 = 0.05;
  let f: f32 = 120.0;
  let v = position - view.eye;
  let z = dot(v, view.forwardDir);
  let xy = vec2f(dot(v, view.rightDir), dot(v, view.upDir)) * view.focal;
  let depth = ((f + n) * z - 2.0 * f * n) / (f - n);
  return vec4f(xy.x, -xy.y, (depth + z) * 0.5, z);
}
`;

/** The scene: each vertex placed from the camera's basis, and each pixel's
 *  colour and light written to two targets. */
export const KEEL_SCENE = /* wgsl */ `
${SURFACE}${SLOTS}${HULL_PAINT}${DECK_VIEW}
@group(0) @binding(1) var atlas: texture_2d<f32>;
@group(0) @binding(2) var blended: sampler;
@group(0) @binding(3) var slots: texture_2d<u32>;

struct Placed {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
  @location(1) @interpolate(perspective, centroid) light: vec4f,
  @location(2) @interpolate(perspective, centroid) inside: vec2f,
  @location(3) @interpolate(perspective, centroid) local: vec3f,
  @location(4) @interpolate(flat) polish: f32,
}

@vertex fn place(@builtin(instance_index) leaf: u32, @location(0) local: vec3f, @location(1) texUV: vec2f, @location(2) lighting: vec4f) -> Placed {
  var position = local;
  if (leaf != 0u) {
    let gap = select(view.gaps.x, view.gaps.y, leaf > 2u);
    position.x += select(gap, -gap, (leaf & 1u) == 1u);
  }
  let polish=select(0.,round(lighting.a*255.),view.atmospheric>0. && lighting.a<.01);
  let glow=select(lighting.a,0.,polish>0.);
  return Placed(clipOf(position), texUV, vec4f(lighting.rgb,glow), texUV, position,polish);
}

// The art's bake inside is neutral and about a quarter as bright as the bridge: it is raised to the bridge's, its
// shadows least, under the same lamps. What glows keeps its own light.
fn aboard(baked: vec3f, glows: f32) -> vec3f {
  let level = max(baked.r, max(baked.g, baked.b));
  let lamps = vec3f(view.lampRed, view.lampGreen, view.lampBlue) * 0.8 + 0.2;
  return mix(baked * lamps * 2.9 / (1.0 + 1.9 * level), baked, glows);
}

struct Lit {
  @location(0) sceneColour: vec4f,
  @location(1) emission: vec4f,
  @builtin(sample_mask) covered: u32,
}

@fragment fn surface(placed: Placed) -> Lit {
  // At an edge a pixel's middle can fall off the face, into the next tile: read where the face covers the pixel.
  let ink = surfaceAt(atlas, blended, placed.inside, dpdx(placed.uv), dpdy(placed.uv), slotAt(slots, atlas, placed.inside));
  let plane=cross(dpdx(placed.local),dpdy(placed.local));
  let covered = cutout(ink.a);
  if (covered == 0u) {
    discard;
  }
  var pigment = ink.rgb / ink.a;
  if (textureDimensions(atlas).y == 512u) {
    pigment = hullPaint(atlas, placed.inside, placed.local, pigment);
  }
  let light=select(placed.light.rgb, aboard(placed.light.rgb, placed.light.a), view.atmospheric > 0.0);
  var c = pigment * light;
  if(placed.polish>0.){
    // A broad reflection of the strip overhead. Keep the tint of the
    // nearest lamp and the commander's lighting, including under a lid.
    let n=plane/max(length(plane),1e-12);
    let ray=normalize(placed.local-view.eye);
    let grazing=1.-saturate(abs(dot(n,ray)));
    let sky=reflect(ray,n).y;
    let strip=1.-smoothstep(.03,.23,abs(sky-.33));
    let fresnel=grazing*grazing;
    let strength=select(.12,.26,placed.polish>1.);
    c+=light*vec3f(.77,.92,1.)*strength*(.3+.7*strip)*(.09+.91*fresnel);
  }
  let fog = view.atmospheric * clamp((1.0 / placed.position.w - 2.0) * 0.007, 0.0, 0.16);
  // Keep the dark grounds of the pixel displays out of the light mask.
  let strength = mix(max(c.r, max(c.g, c.b)), dot(c, vec3f(0.299, 0.587, 0.114)), 0.6);
  return Lit(vec4f(mix(c, vec3f(67.0, 93.0, 110.0) / 255.0, fog), 1.0), vec4f(c * (placed.light.a * smoothstep(0.28, 0.89, strength)), 1.0), covered);
}
`;

/** The full-screen triangle the light's passes and the composite draw, its uv from the first row stored. */
const COVER = /* wgsl */ `
struct Covered {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
}

@vertex fn cover(@builtin(vertex_index) index: u32) -> Covered {
  let uv = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
  return Covered(vec4f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, 0.0, 1.0), uv);
}
`;

/** The light at quarter resolution: four bilinear fetches average a 4x4 footprint, so tiny lamps survive. */
export const KEEL_REDUCE = /* wgsl */ `${COVER}
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var filtered: sampler;

@fragment fn reduce(covered: Covered) -> @location(0) vec4f {
  let d = 1.0 / vec2f(textureDimensions(source));
  let e = vec2f(d.x, -d.y);
  let uv = covered.uv;
  return 0.25 * (textureSampleLevel(source, filtered, uv + d, 0.0) + textureSampleLevel(source, filtered, uv - d, 0.0)
    + textureSampleLevel(source, filtered, uv + e, 0.0) + textureSampleLevel(source, filtered, uv - e, 0.0));
}
`;

/** One way of the separable Gaussian, `stepUV` a texel across or down. */
export const KEEL_BLUR = /* wgsl */ `${COVER}
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var filtered: sampler;
@group(0) @binding(2) var<uniform> stepUV: vec2f;

fn pairAt(uv: vec2f, radius: f32) -> vec4f {
  let d = stepUV * radius;
  return textureSampleLevel(source, filtered, uv - d, 0.0) + textureSampleLevel(source, filtered, uv + d, 0.0);
}

@fragment fn blur(covered: Covered) -> @location(0) vec4f {
  let uv = covered.uv;
  return ${GAUSSIAN.centre} * textureSampleLevel(source, filtered, uv, 0.0)
    ${GAUSSIAN.pairs.map(([radius, weight]) => `+ ${weight} * pairAt(uv, ${radius})`).join(' ')};
}
`;

/** The picture: the scene with its bloom screened over it, the vignette, and an alpha that keeps a soft halo
 *  where the hull's glow spills past it onto what is behind. */
export const KEEL_COMPOSITE = /* wgsl */ `${COVER}
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var filtered: sampler;
@group(0) @binding(2) var glow: texture_2d<f32>;

@fragment fn finish(covered: Covered) -> @location(0) vec4f {
  // What the passes before stored bottom row first comes out top row first.
  let at = vec2i(covered.position.xy);
  let scene = textureLoad(source, vec2i(at.x, i32(textureDimensions(source).y) - 1 - at.y), 0);
  let uv = vec2f(covered.uv.x, 1.0 - covered.uv.y);
  let bloom = textureSampleLevel(glow, filtered, uv, 0.0).rgb * 0.34;
  var c = scene.rgb + (1.0 - scene.rgb) * bloom;
  let v = uv - 0.5;
  c *= 1.0 - 0.105 * smoothstep(0.05, 0.5, dot(v, v));
  return vec4f(c, max(scene.a, max(c.r, max(c.g, c.b))));
}
`;
