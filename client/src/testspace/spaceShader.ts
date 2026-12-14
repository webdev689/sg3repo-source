// The testspace's shaders. The view is drawn small, a pixel of it a pixel of the forge's sheets, then laid on the
// canvas whole pixels at a time. Flat things (points, lines, triangles) come as pixels with a depth; a sprite is a
// frame of the sheets laid on the view at a whole or a whole share of its size, each texel at the depth its sheet gives
// it, so the ship's layers and what flies past it hide each other as they stand. A painted sprite's texels on a paint
// channel take that channel's chosen ramp, step for step, and trade the primary for the secondary where the chosen
// pattern holds (tools/forge/shipdraw.py `paint_byte`).

/** Floats in the uniform: the view's size, the chosen pattern; the depth's units and the farthest; the channels'
 *  built steps; and sixteen colours a channel, as drawn and as painted. */
export const PAINT_FLOATS = 3 * 4 + 2 * 64 * 4;
/** Floats a sprite: where its corner lands (x, y), its middle's depth (metres) and whether it is painted; where its
 *  cell starts on its page (x, y), its scale and its page; its cell's size. */
export const SPRITE_FLOATS = 10;
/** The channels a ship's paint has, at most. */
export const CHANNELS = 4;

export const SPACE_SHADER = /* wgsl */ `
struct Paint {
  view: vec4f,
  depth: vec4f,
  bases: vec4f,
  drawn: array<vec4f, 64>,
  painted: array<vec4f, 64>,
}
@group(0) @binding(0) var<uniform> paint: Paint;
@group(0) @binding(1) var colour_pages: texture_2d_array<f32>;
@group(0) @binding(2) var depth_pages: texture_2d_array<f32>;

fn clip(xy: vec2f, depth: f32) -> vec4f {
  return vec4f(xy.x / paint.view.x * 2.0 - 1.0, 1.0 - xy.y / paint.view.y * 2.0, depth, 1.0);
}

struct FlatOut { @builtin(position) at: vec4f, @location(0) rgb: vec3f }

@vertex fn flat_vertex(@location(0) xy: vec2f, @location(1) depth: f32, @location(2) rgb: vec3f) -> FlatOut {
  return FlatOut(clip(xy, depth), rgb);
}

@fragment fn flat_texel(input: FlatOut) -> @location(0) vec4f {
  return vec4f(input.rgb, 1.0);
}

struct SpriteOut {
  @builtin(position) at: vec4f,
  @location(0) @interpolate(flat) place: vec4f,
  @location(1) @interpolate(flat) source: vec4f,
  @location(2) @interpolate(flat) cell: vec2f,
}

@vertex fn sprite_vertex(
  @builtin(vertex_index) corner: u32,
  @location(0) place: vec4f,
  @location(1) source: vec4f,
  @location(2) cell: vec2f,
) -> SpriteOut {
  let unit = vec2f(f32(corner & 1u), f32(corner >> 1u));
  let depth = clamp(place.z / paint.depth.z, 0.0, 1.0);
  return SpriteOut(clip(place.xy + unit * cell * source.z, depth), place, source, cell);
}

// A texel on a paint channel as painted: found on its channel's ramp as drawn, and taken to the same step of the
// ramp chosen, or the other channel's, offset by the two channels' built steps, where the pattern trades them.
fn painted(rgb: vec3f, byte: u32) -> vec3f {
  var channel = i32(byte & 7u);
  if (channel == 0 || channel > ${CHANNELS}) { return rgb; }
  let bytes = round(rgb * 255.0);
  var step = -1;
  for (var rung = 0; rung < 16; rung++) {
    if (all(bytes == paint.drawn[(channel - 1) * 16 + rung].rgb)) { step = rung; break; }
  }
  if (step < 0) { return rgb; }
  let pattern = i32(paint.view.z);
  if (pattern >= 0 && channel <= 2 && ((byte >> u32(3 + pattern)) & 1u) == 1u) {
    let other = 3 - channel;
    step = clamp(step - i32(paint.bases[channel - 1]) + i32(paint.bases[other - 1]), 0, 15);
    channel = other;
  }
  return paint.painted[(channel - 1) * 16 + step].rgb / 255.0;
}

struct SpriteTexel { @location(0) colour: vec4f, @builtin(frag_depth) depth: f32 }

@fragment fn sprite_texel(input: SpriteOut) -> SpriteTexel {
  let texel = vec2i(floor((input.at.xy - input.place.xy) / input.source.z));
  if (any(texel < vec2i(0)) || any(texel >= vec2i(input.cell))) { discard; }
  let at = vec2i(input.source.xy) + texel;
  let page = i32(input.source.w);
  let colour = textureLoad(colour_pages, at, page, 0);
  if (colour.a < 0.5) { discard; }
  let bytes = vec3u(round(textureLoad(depth_pages, at, page, 0).rgb * 255.0));
  let metres = f32(bytes.x * 256u + bytes.y) / paint.depth.y + paint.depth.x;
  let rgb = select(colour.rgb, painted(colour.rgb, bytes.z), input.place.w > 0.5);
  return SpriteTexel(vec4f(rgb, 1.0), clamp((input.place.z + metres) / paint.depth.z, 0.0, 1.0));
}
`;

/** Lays the small view on the canvas: each canvas pixel takes the view's pixel it falls in, whole pixels at a time,
 *  the view centred. */
export const LAY_SHADER = /* wgsl */ `
struct Lay { scale: vec4f }
@group(0) @binding(0) var<uniform> lay: Lay;
@group(0) @binding(1) var small: texture_2d<f32>;

@vertex fn lay_vertex(@builtin(vertex_index) corner: u32) -> @builtin(position) vec4f {
  let unit = vec2f(f32((corner << 1u) & 2u), f32(corner & 2u));
  return vec4f(unit * 2.0 - 1.0, 0.0, 1.0);
}

@fragment fn lay_texel(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let texel = vec2i(floor((at.xy - lay.scale.yz) / lay.scale.x));
  let size = vec2i(textureDimensions(small));
  if (any(texel < vec2i(0)) || any(texel >= size)) { return vec4f(0.0, 0.0, 0.0, 1.0); }
  return textureLoad(small, texel, 0);
}
`;
