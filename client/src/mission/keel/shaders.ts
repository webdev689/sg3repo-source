// The Keel's shaders, line for line from ChatGPT's deck viewer (`gpuRenderer` in The Hollow Orbit's
// `assets/keel.js`), in WGSL. Two things move with the API the reference drew with. Its depth runs over [-w, w] and
// WebGPU's over [0, w], so the scene's depth is moved as its browsers move it. And it stores a picture bottom row first
// where WebGPU stores it top first: the scene is drawn upside down, so every pass before the composite stores what the
// reference stores, edges that fall on a pixel's centre break as they break there, and the atlas's derivatives are the
// reference's; the composite turns the picture upright.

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

/** The scene: each vertex placed from the camera's basis, the Chart projection spun about z=-11.3, and each pixel's
 *  colour and light written to two targets. */
export const KEEL_SCENE = /* wgsl */ `
struct View {
  eye: vec3f,
  atmospheric: f32,
  rightDir: vec3f,
  upDir: vec3f,
  forwardDir: vec3f,
  focal: vec2f,
  spin: vec2f,
}
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var atlas: texture_2d<f32>;
@group(0) @binding(2) var nearest: sampler;

struct Placed {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
  @location(1) light: vec4f,
}

@vertex fn place(@location(0) position: vec3f, @location(1) texUV: vec2f, @location(2) lighting: vec4f) -> Placed {
  let n: f32 = 0.05;
  let f: f32 = 120.0;
  var p = position;
  if (view.spin.x != 0.0) {
    let q = p.xz + vec2f(0.0, 11.3);
    let r = vec2f(q.x * view.spin.y - q.y * view.spin.x, q.x * view.spin.x + q.y * view.spin.y) - vec2f(0.0, 11.3);
    p = vec3f(r.x, p.y, r.y);
  }
  let v = p - view.eye;
  let z = dot(v, view.forwardDir);
  let xy = vec2f(dot(v, view.rightDir), dot(v, view.upDir)) * view.focal;
  let depth = ((f + n) * z - 2.0 * f * n) / (f - n);
  return Placed(vec4f(xy.x, -xy.y, (depth + z) * 0.5, z), texUV, lighting);
}

struct Lit {
  @location(0) sceneColour: vec4f,
  @location(1) emission: vec4f,
}

@fragment fn surface(placed: Placed) -> Lit {
  // Anisotropy only when the projected pixel spans more than one texel.
  // The 1.32 px cap keeps every tap inside its two-pixel atlas gutter.
  let sz = vec2f(textureDimensions(atlas));
  let ax = dpdx(placed.uv) * sz;
  let ay = dpdy(placed.uv) * sz;
  let span = max(length(ax), length(ay));
  var texel = textureSampleLevel(atlas, nearest, placed.uv, 0.0);
  if (span > 1.05 && texel.a > 0.99) {
    let u = clamp(0.36 * ax + 0.13 * ay, vec2f(-1.32), vec2f(1.32)) / sz;
    let v = clamp(0.36 * ay - 0.13 * ax, vec2f(-1.32), vec2f(1.32)) / sz;
    let box = textureSampleLevel(atlas, nearest, placed.uv + u, 0.0) + textureSampleLevel(atlas, nearest, placed.uv - u, 0.0)
      + textureSampleLevel(atlas, nearest, placed.uv + v, 0.0) + textureSampleLevel(atlas, nearest, placed.uv - v, 0.0);
    if (box.a > 3.99) {
      texel = mix(texel, box * 0.25, 0.83 * smoothstep(1.05, 2.55, span));
    }
  }
  if (texel.a < 0.5) {
    discard;
  }
  let c = texel.rgb * placed.light.rgb;
  let fog = view.atmospheric * clamp((1.0 / placed.position.w - 2.0) * 0.007, 0.0, 0.16);
  // Keep the dark grounds of the pixel displays out of the light mask.
  let strength = mix(max(c.r, max(c.g, c.b)), dot(c, vec3f(0.299, 0.587, 0.114)), 0.6);
  return Lit(vec4f(mix(c, vec3f(67.0, 93.0, 110.0) / 255.0, fog), 1.0), vec4f(c * (placed.light.a * smoothstep(0.28, 0.89, strength)), 1.0));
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
