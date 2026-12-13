// The testground's world as the GPU draws it: an indigo sky in bands, darker going up; the field's slate floor with a
// line each metre and a brighter one each five; and the course's gunmetal blocks, each face a step of its ramp by how
// squarely it faces the one light, from in front of the course and above. Every colour is a palette step.

/** Floats in the scene's uniform: the view's matrix, five rows of four, and three ramps of sixteen. */
export const SCENE_FLOATS = 16 + 5 * 4 + 3 * 16 * 4;

export const SCENE_SHADER = /* wgsl */ `
// The view: its matrix, its eye, its ways (forward's w how far up and right's w how far across the view sees, as
// tangents), the way toward the light, and the sky's, the floor's and the blocks' ramps.
struct Scene {
  view_projection: mat4x4f,
  eye: vec4f,
  forward: vec4f,
  right: vec4f,
  up: vec4f,
  light: vec4f,
  sky: array<vec4f, 16>,
  ground: array<vec4f, 16>,
  stone: array<vec4f, 16>,
}
@group(0) @binding(0) var<uniform> scene: Scene;

var<private> SCREEN: array<vec2f, 3> = array(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));

struct SkyOut { @builtin(position) position: vec4f, @location(0) screen: vec2f }

@vertex fn sky_vertex(@builtin(vertex_index) index: u32) -> SkyOut {
  let corner = SCREEN[index];
  return SkyOut(vec4f(corner, 1.0, 1.0), corner);
}

// The sky's step by how high the ray from the eye looks: bands, lightest at the horizon.
@fragment fn sky_texel(in: SkyOut) -> @location(0) vec4f {
  let ray = normalize(scene.forward.xyz + scene.right.xyz * in.screen.x * scene.right.w
    + scene.up.xyz * in.screen.y * scene.forward.w);
  let band = floor(sqrt(clamp(ray.z, 0.0, 1.0)) * 6.0);
  return vec4f(scene.sky[u32(clamp(6.0 - band, 1.0, 6.0))].rgb, 1.0);
}

struct Solid {
  @builtin(position) position: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) kind: f32,
}

@vertex fn solid_vertex(@location(0) world: vec3f, @location(1) normal: vec3f, @location(2) kind: f32) -> Solid {
  return Solid(scene.view_projection * vec4f(world, 1.0), world, normal, kind);
}

// How near a line every \`spacing\` metres a point of the floor is, in screen pixels' worth of floor, so a line keeps
// one width near and far; none where the lines would crowd into each other.
fn on_lines(at: vec2f, spacing: f32, pixel: vec2f) -> bool {
  let off = abs(fract(at / spacing + 0.5) - 0.5) * spacing;
  return all(pixel < vec2f(spacing * 0.25)) && any(off < pixel * 0.75);
}

@fragment fn solid_texel(in: Solid) -> @location(0) vec4f {
  let pixel = fwidth(in.world.xy);
  if (in.kind < 0.5) {
    var step = 3u;
    if (on_lines(in.world.xy, 1.0, pixel)) { step = 4u; }
    if (on_lines(in.world.xy, 5.0, pixel)) { step = 6u; }
    return vec4f(scene.ground[step].rgb, 1.0);
  }
  let lit = max(dot(normalize(in.normal), scene.light.xyz), 0.0);
  return vec4f(scene.stone[u32(3.0 + round(lit * 7.0))].rgb, 1.0);
}
`;
