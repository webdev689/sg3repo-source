// The figure's card, stacked on the GPU: each pixel of the card reads every layer's texel from its strip and keeps
// the one the forge's law draws (`stack.ts` `weigh`, which this follows line for line), its skin swapped to the
// figure's tone, and lit by a shot's light where one falls (`cardLight.ts`). A card stands in the world, each texel at
// its own depth so a block hides what is behind it, or lies on the design screen, as first person's hands do.
import { CARD_LIGHT_WGSL } from './cardLight.ts';

/** The most layers a card stacks: one strip texture each. */
export const MOST_LAYERS = 8;
/** Floats in the card's uniform: six rows of four, sixteen skin steps each way, three rows a layer, the light, the
 *  cut, the smear, the element's pulse and the colour channels' ramps. */
export const CARD_FLOATS = 6 * 4 + 2 * 16 * 4 + MOST_LAYERS * 3 * 4 + 5 * 4;

const strips = Array.from({ length: MOST_LAYERS }, (_unused, index) => index);

export const STACK_SHADER = /* wgsl */ `
struct Scene { view_projection: mat4x4f }
@group(0) @binding(0) var<uniform> scene: Scene;

// A layer: its cell's size and its shift from the card's box (cell.zw); where its frame's cell starts on the strip,
// how far down the strip its depth lies, and the mark of its texels whose skin is swapped (place); its order, cover
// and under (weigh).
struct Layer { cell: vec4f, place: vec4f, weigh: vec4f }
// The card: its feet in the world and whether it is mirrored; its right in the world and the metres a pixel spans;
// the level way from the eye to it and the parts whose skin a worn layer hides (a bit each); its box and the box's
// root; the depth's base and scale, its layers and whether the view shows a drape's outside; on the design screen,
// the box's corner and the screen's size; a shot's light; on the design screen, the ellipse cut out of it (its
// middle and half sizes; none at 0); in the world, a smear's colour (w 1 for a smear); the mark of a blade's
// element and the steps its pulse lifts it this frame (cardLight.ts), and the mark of the first colour channel; and
// the ramp each colour channel takes (dyed; none below 0).
struct Card {
  feet: vec4f,
  right: vec4f,
  toward: vec4f,
  box: vec4f,
  depth: vec4f,
  screen: vec4f,
  skin_from: array<vec4f, 16>,
  skin_to: array<vec4f, 16>,
  layers: array<Layer, ${MOST_LAYERS}>,
  lit: vec4f,
  cut: vec4f,
  smear: vec4f,
  glow: vec4f,
  dye: vec4f,
}
@group(1) @binding(0) var<uniform> card: Card;
${CARD_LIGHT_WGSL}
${strips.map((index) => `@group(1) @binding(${index + 1}) var strip${index}: texture_2d<f32>;`).join('\n')}

const FAR = 0x7fffffff;
const NO_PART = 0;
const TORSO = 1;
const WEAPON = 9;
const DRAPE = 10;
// A smear shows only the figure's shape this high over its feet (metres): above the hips, as No Shores' does.
const SMEAR_ABOVE_M = 0.95;

fn strip_texel(index: u32, at: vec2i) -> vec4f {
  switch index {
${strips.map((index) => `    case ${index}u: { return textureLoad(strip${index}, at, 0); }`).join('\n')}
    default: { return vec4f(0.0); }
  }
}

fn hangs_over(part: i32) -> bool {
  return part != 2 && part != 3 && part != 7 && part != 8 && part != WEAPON;
}

fn orders_meet(first: i32, second: i32) -> bool {
  if (first == NO_PART || second == NO_PART) { return true; }
  if (first == WEAPON || second == WEAPON) { return false; }
  if (first == second) { return true; }
  if (first == DRAPE) { return hangs_over(second); }
  if (second == DRAPE) { return hangs_over(first); }
  return false;
}

fn skinned(rgb: vec3f) -> vec3f {
  let bytes = round(rgb * 255.0);
  for (var rung = 0u; rung < 16u; rung++) {
    if (all(bytes == card.skin_from[rung].rgb)) { return card.skin_to[rung].rgb / 255.0; }
  }
  return rgb;
}

// A texel in a colour channel (an outfit's or a weapon's main, second, accent or light, marked from glow.z on) keeps
// its step and takes the ramp the card picks for its channel, as dyed in stack.ts does.
fn dyed(rgb: vec3f, tone: i32) -> vec3f {
  let channel = tone - i32(card.glow.z);
  if (card.glow.z <= 0.0 || channel < 0 || channel > 3) { return rgb; }
  let ramp = i32(card.dye[channel]);
  let found = palette_index(vec4f(rgb, 1.0));
  if (ramp < 0 || found < 0) { return rgb; }
  return palette[ramp * 16 + found % 16].rgb / 255.0;
}

struct Stacked { colour: vec4f, lies: i32, part: i32, tone: i32 }

// The texel each layer draws at the box's pixel, weighed bottom first as stack.ts weighs them.
fn stack(pixel: vec2i) -> Stacked {
  let outside = card.depth.w > 0.5;
  var best = FAR;
  var best_order = 0;
  var best_cover = 0;
  var best_under = 0;
  var best_part = 0;
  var best_tone = 0;
  var worn = FAR;
  var colour = vec4f(0.0);
  let count = min(u32(card.depth.z), ${MOST_LAYERS}u);
  for (var index = 0u; index < count; index++) {
    let layer = card.layers[index];
    let at = pixel + vec2i(layer.cell.zw);
    if (any(at < vec2i(0)) || any(at >= vec2i(layer.cell.xy))) { continue; }
    let texel_at = vec2i(layer.place.xy) + at;
    let own = strip_texel(index, texel_at);
    if (own.a == 0.0) { continue; }
    let bytes = vec3i(round(strip_texel(index, texel_at + vec2i(0, i32(layer.place.z))).rgb * 255.0));
    let lies = bytes.x * 256 + bytes.y;
    let part = bytes.z & 15;
    // Skin on a part a worn layer hides is left out before it is weighed, as stack.ts leaves it out.
    let skin = i32(round(layer.place.w));
    if (skin > 0 && (bytes.z >> 4u) == skin && ((u32(card.toward.w) >> u32(part)) & 1u) == 1u) { continue; }
    let order = i32(layer.weigh.x);
    let cover = i32(layer.weigh.y);
    let under = i32(layer.weigh.z);
    if (part != DRAPE && under == 0 && lies < worn) { worn = lies; }
    if (best != FAR) {
      let meet = orders_meet(part, best_part);
      var mine = select(0, order, meet);
      var theirs = select(0, best_order, meet);
      if (part == TORSO && best_part == TORSO) {
        if (cover > 0 && best_order < order) { mine = cover; }
        else if (best_cover > 0 && order < best_order) { theirs = best_cover; }
      }
      let bare = worn == FAR;
      // 0 undecided, 1 drawn, 2 not drawn, whatever the depths.
      var wins = 0;
      if (part == DRAPE && best_under > 0) {
        if (order <= best_order) {
          if (!bare && best < worn) { wins = 2; } else if (bare) { theirs += best_under; }
        } else if (outside || (!bare && lies < worn)) { wins = 1; }
      }
      if (best_part == DRAPE && under > 0) {
        if (order >= best_order) {
          if (!bare && lies < worn) { wins = 1; } else if (bare) { mine += under; }
        } else if (outside || (!bare && best < worn)) { wins = 2; }
      }
      if (wins == 2 || (wins == 0 && lies - mine >= best - theirs)) { continue; }
    }
    best = lies;
    best_order = order;
    best_cover = cover;
    best_under = under;
    best_part = part;
    best_tone = bytes.z >> 4u;
    // A texel's skin is swapped where the forge marked it skin, in its blue's high four bits.
    let marked = skin > 0 && (bytes.z >> 4u) == skin;
    colour = vec4f(dyed(select(own.rgb, skinned(own.rgb), marked), i32(bytes.z >> 4u)), 1.0);
  }
  return Stacked(colour, best, best_part, best_tone);
}

var<private> CORNERS: array<vec2f, 6> = array(
  vec2f(0, 0), vec2f(1, 0), vec2f(0, 1), vec2f(0, 1), vec2f(1, 0), vec2f(1, 1),
);

struct CardOut { @builtin(position) position: vec4f, @location(0) corner: vec2f }

// The box's pixel under a corner's share of it, mirrored where the card is.
fn box_pixel(corner: vec2f) -> vec2i {
  let size = card.box.xy;
  var pixel = vec2i(min(floor(corner * size), size - 1.0));
  if (card.feet.w > 0.5) { pixel.x = i32(size.x) - 1 - pixel.x; }
  return pixel;
}

// Where a corner's share of the box stands in the world: upright on the feet, across the eye's right, a mirrored
// card's root laid from its other side.
fn on_card(corner: vec2f) -> vec3f {
  let size = card.box.xy;
  let root_x = select(card.box.z, size.x - card.box.z, card.feet.w > 0.5);
  let across = (corner.x * size.x - root_x) * card.right.w;
  let up = (card.box.w - corner.y * size.y) * card.right.w;
  return card.feet.xyz + card.right.xyz * across + vec3f(0.0, 0.0, up);
}

@vertex fn card_in_world(@builtin(vertex_index) index: u32) -> CardOut {
  let corner = CORNERS[index];
  return CardOut(scene.view_projection * vec4f(on_card(corner), 1.0), corner);
}

struct Drawn { @location(0) colour: vec4f, @builtin(frag_depth) depth: f32 }

// Each texel stands as far before or behind the card as the forge measured it from the feet, so a block between
// the eye and part of the body hides that part alone.
@fragment fn card_in_world_texel(in: CardOut) -> Drawn {
  let pixel = box_pixel(in.corner);
  let stacked = stack(pixel);
  if (stacked.colour.a == 0.0) { discard; }
  let metres = f32(stacked.lies) / card.depth.y + card.depth.x;
  let clip = scene.view_projection * vec4f(on_card(in.corner) + card.toward.xyz * metres, 1.0);
  let depth = clamp(clip.z / clip.w, 0.0, 1.0);
  // A smear is the shape above the hips in one colour, drawn before its figure and leaving the depth to it.
  if (card.smear.w > 0.5) {
    if ((card.box.w - f32(pixel.y)) * card.right.w <= SMEAR_ABOVE_M) { discard; }
    return Drawn(vec4f(card.smear.rgb, 1.0), depth);
  }
  return Drawn(shot_lit(pulsed(stacked.colour, stacked.tone, pixel), stacked.part, pixel), depth);
}

@vertex fn card_on_screen(@builtin(vertex_index) index: u32) -> CardOut {
  let corner = CORNERS[index];
  let design = card.screen.xy + corner * card.box.xy;
  let clip = vec2f(design.x / card.screen.z * 2.0 - 1.0, 1.0 - design.y / card.screen.w * 2.0);
  return CardOut(vec4f(clip, 0.0, 1.0), corner);
}

// Nothing is drawn inside the cut: an optic's lens shows only the view through it.
@fragment fn card_on_screen_texel(in: CardOut) -> @location(0) vec4f {
  let off = (card.screen.xy + in.corner * card.box.xy - card.cut.xy) / max(card.cut.zw, vec2f(1e-6));
  if (card.cut.z > 0.0 && dot(off, off) < 1.0) { discard; }
  let pixel = box_pixel(in.corner);
  let stacked = stack(pixel);
  if (stacked.colour.a == 0.0) { discard; }
  return shot_lit(pulsed(stacked.colour, stacked.tone, pixel), stacked.part, pixel);
}
`;
