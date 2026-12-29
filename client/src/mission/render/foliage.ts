// One description for the mission, both GPU passes and the offline viewer. All cells have a transparent gutter.
export const columns = 4,
  rows = 8,
  pitch = 64,
  inset = 2;
// Zero-based slots after the ground-cover bank select four living, four ash and four Axis trees.
export const crownPitch = 192,
  crownSize = [158, 182] as const,
  crownStart = columns * rows;
export const crownBreadth = [1, 0.75, 1.04, 0.9] as const;
export const crownSheet = [0, 0, crownPitch * columns, crownPitch * 3] as const;
export const crownCell = (index: number) =>
  [
    (index % columns) * crownPitch + (crownPitch - crownSize[0]) / 2,
    Math.floor(index / columns) * crownPitch + (crownPitch - crownSize[1]) / 2,
    ...crownSize,
  ] as const;
export const plantSheet = [0, 0, pitch * columns, pitch * rows] as const;
export const leafCell = (index: number) =>
  [
    (index % columns) * pitch + inset,
    Math.floor(index / columns) * pitch + inset,
    pitch - 2 * inset,
    pitch - 2 * inset,
  ] as const;

/** Slopes in centimetres per metre. Two signed bytes and the corner fit exactly in the sprite's V coordinate.
 *  The same cached plant stays seated as the camera turns or rolls. Flat cards retain their old coordinates. */
export function gradeKey(dx = 0, dz = 0): number {
  const byte = (v: number) => Math.round(Math.max(-1.27, Math.min(1.27, v)) * 100) & 255;
  return byte(dx) | (byte(dz) << 8);
}

export const LEAF = /* wgsl */ `
fn gradeOf(bits:f32)->vec2f {
  let pair=vec2u(u32(bits),u32(bits)>>8u);
  return (vec2f((pair+vec2u(128u))&vec2u(255u))-128.)*.01;
}
fn seat(bits:f32, lateral:vec2f, h:f32, v:f32)->f32 {
  // Tall trees stay vertical. On low growth the root follows the slope and the tips lean less.
  let base=clamp(dot(gradeOf(bits),lateral),-.7*h,.7*h);
  return base*mix(.54,1.,v)*(1.-smoothstep(1.5,4.2,h));
}
const GROUND_CELLS=${crownStart}.;
fn crownOrigin(slot:f32)->vec2f {
  let n=slot-GROUND_CELLS-1.;
  return vec2f(n%${columns}.,floor(n/${columns}.))*${crownPitch}.;
}
fn crownAt(slot:f32,local:vec2f)->vec2f{
  let size=vec2f(${crownSize[0]}.,${crownSize[1]}.);
  return (crownOrigin(slot)+.5*(${crownPitch}.-size)+local*size)/vec2f(${crownSheet[2]}.,${crownSheet[3]}.);
}
fn plot(slot:f32)->vec2f {
  let n=slot-1.;
  return vec2f(n%${columns}.,floor(n/${columns}.))*${pitch}.;
}
fn leafAt(slot:f32,local:vec2f)->vec2f {
  return (plot(slot)+${inset}.+${pitch - 2 * inset}.*local)/vec2f(${plantSheet[2]}.,${plantSheet[3]}.);
}
`;

/** How far off, in metres, the last of the loose stones has sunk from view. The finer leaves are gone before them. */
export const sunkAt = 76;
export const FADE = /* wgsl */ `
fn blade(range:f32)->f32 {return 1.-smoothstep(38.,62.,range);}
fn chip(range:f32)->f32 {return 1.-smoothstep(54.,${sunkAt}.,range);}
`;
