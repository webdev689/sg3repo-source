// The same Keel sheet lives alone in the ship viewer and at the bottom
// of Raum's material atlas. Sample in local ship space in either shot.
export const HULL_PAINT = /* wgsl */ `
fn hullPaint(sheet: texture_2d<f32>, uv: vec2f, p: vec3f, baseInk: vec3f) -> vec3f {
  let size = textureDimensions(sheet);
  let offset = i32(size.y) - 512;
  let tile = uv * vec2f(size) - vec2f(0., f32(offset));
  // Just the four structural steel tiles. Never cover lettering, glass or fittings.
  if (tile.y >= 132. || tile.x < 132. || tile.x >= 660.) { return baseInk; }
  let z = abs(p.z);
  // Protect the recessed hullC backing of the nameplate on both sides.
  if (abs(z - 1.816) < .002 && p.x < -3.08 && p.x > -7.8 && p.y > -1. && p.y < -.16) {
    return baseInk;
  }
  let down = 1.81 - p.y + min(z, 1.08) + 0.43 * max(0., z - 1.08);
  let coord = vec2i(vec2f((p.x + 9.) * 44., down * 30.));
  let origin = vec2i(0, offset + 336);
  var ink = baseInk;
  if (all(coord >= vec2i(0)) && all(coord < vec2i(880, 176))) {
    let coat = textureLoad(sheet, origin + coord, 0);
    // Preserve variations from the yard's original worn plate underneath.
    let wear = clamp(.77 + dot(baseInk, vec3f(.19)), .76, 1.12);
    ink = mix(ink, coat.rgb * wear, coat.a * .94);
  }
  // Reverse the horizontal projection on port so asymmetric foundry
  // marks always read correctly. Both badges clear the forward trim.
  let sealUV = vec2f((p.x + 6.4125) * sign(p.z), .738 - p.y) / .64 + .5;
  if (abs(z - 1.78) < .003 && all(sealUV >= vec2f(0.)) && all(sealUV < vec2f(1.))) {
    let seal = textureLoad(sheet, origin + vec2i(896, 0) + vec2i(sealUV * 120.), 0);
    ink = mix(ink, seal.rgb * 1.19, seal.a);
  }
  let unionUV = vec2f((p.x + 5.52) * sign(p.z), .738 - p.y) / .64 + .5;
  if (abs(z - 1.78) < .003 && all(unionUV >= vec2f(0.)) && all(unionUV < vec2f(1.))) {
    let badge = textureLoad(sheet, origin + vec2i(896, 124) + vec2i(unionUV * 50.), 0);
    ink = mix(ink, badge.rgb * 1.19, badge.a);
  }
  return ink;
}
`;
