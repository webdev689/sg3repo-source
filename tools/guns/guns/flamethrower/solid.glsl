// The Flamethrower, as the owner approved it: slotted heat shield and flared nozzle, a hose arched over the top, a
// dial to the eye, the pilot line and its sight glass along the left shoulder, hazard marks down the side.
const vec2 HULL[8] = vec2[8](vec2(-.0270, -.0380), vec2(-.0290, -.0080), vec2(-.0290, .0150), vec2(-.0190, .0270),
                             vec2(.0180, .0270), vec2(.0260, .0190), vec2(.0260, -.0420), vec2(.0170, -.0540));
vec2 solid(vec3 p) {
  vec2 d = vec2(9., 0.);
  float x = p.x, y = p.y, z = p.z, ax = abs(x), l = length(p.xy), a = atan(y, x);
  // Barrel, and the heat shield over it: two rows of long slots.
  d = near(d, part(rodz(p, .0205, .2000, .5200), RUBBER));
  float row = floor((z - .2740) / .0880), slot = (row + .5) * .0880 + .2740, k = 1.0472,
        c = (fract(a / k + (row - 2. * floor(row / 2.)) * .5) - .5) * k * l, sh = ringz(p, .0300, .0035, .2560,
            .4640);
  if (z > .2740 && z < .4500) sh = max(sh, .0086 - length(vec2(max(abs(z - slot) - .0250, 0.), c)));
  d = near(d, part(sh * .85, STEEL));
  d = near(d, part(ringz(p, .0305, .0058, .2420, .2620), PLATE));
  d = near(d, part(ringz(p, .0305, .0050, .4500, .4680), PLATE));
  // The nozzle: a copper throat, a bell that opens ahead, its lip thick.
  d = near(d, part(rodz(p, .0265, .4680, .5000), COPPER));
  d = near(d, part(max(conez(p, .0260, .0420, .4920, .5760), -conez(p, .0180, .0370, .5050, .6000)), HOT));
  d = near(d, part(ringz(p, .0415, .0044, .5700, .5920), HOT));
  // The pilot line along the left shoulder, a cup at its end, and the fuel's own glass let into it.
  vec3 u = p - vec3(-.0310, .0245, 0.);
  d = near(d, part(rodz(u, .0040, -.0300, .5620), COPPER));
  d = near(d, part(conez(u, .0058, .0100, .5560, .5960), BRASS));
  d = near(d, part(hexz(u, .0076, .2440, .2600), PLATE));
  d = near(d, part(rodz(u, .0058, .0100, .1500), GAUGE));
  d = near(d, part(min(hexz(u, .0074, .0000, .0120), hexz(u, .0074, .1480, .1600)), BRASS));
  // The receiver, and the bolted cover along the left of its top.
  d = near(d, part(prism(p, HULL, -.0460, .2280), STEEL));
  if (min(abs(z - .1560), abs(z + .0160)) < .0014 && d.x < .0012) d.y += DARK;
  d = near(d, part(slab(p, -.0180, -.0050, .0240, .0325, -.0300, .1500, .0016), PLATE));
  for (int i = 0; i < 4; i++) d = near(d, part(length(p - vec3(-.0115, .0322, float(i) * .0520 - .0150)) - .0030,
      BRASS));
  // Cooling fins beside it, tall enough to throw a shadow between them.
  d = near(d, part(slab(p, -.0030, .0170, .0240, .0290, -.0100, .2200, .0010), RUBBER));
  d = near(d, part(max(slab(p, -.0030, .0170, .0260, .0362, -.0100, .2200, .0010), abs(cell(z + .0100,
      .0270)) - .0082), STEEL));
  // Its left side: a sunk panel with the hazard marks and vents ahead of it.
  d.x = max(d.x, -slab(p, -.0400, -.0262, -.0120, .0070, .0000, .1400, .0010));
  float hz = fract((z + y * 1.2) * 28.);
  d = near(d, vec2(slab(p, -.0300, -.0268, -.0104, .0054, .0020, .1380, .0004),
      float(AMBER) + (hz < .42 ? DARK : 0.)));
  d.x = max(d.x, -max(slab(p, -.0400, -.0240, -.0120, .0070, .1520, .2160, .0008), abs(cell(z - .1520,
      .0213)) - .0050));
  // Its right side, which the inventory sees: a raised plate, vents, bolts and the same marks.
  d = near(d, part(slab(p, .0200, .0290, -.0380, .0020, .0100, .1500, .0020), PLATE));
  d.x = max(d.x, -max(slab(p, .0250, .0400, -.0300, -.0050, .0300, .1100, .0008), abs(cell(z - .0300,
      .0200)) - .0050));
  d = near(d, vec2(slab(p, .0200, .0275, .0070, .0150, -.0200, .2100, .0008), float(AMBER) + (hz < .42 ? DARK : 0.)));
  d = near(d, part(length(vec3(x - .0290, abs(y + .0180) - .0150, abs(z - .0800) - .0620)) - .0040, BRASS));
  // The bed the tank hangs in: two arms round from the right.
  for (int i = 0; i < 2; i++)
    d = near(d, part(max(ringz(p - vec3(-.0160, -.0640, 0.), .0465, .0070, .1240 + float(i) * .0800,
        .1500 + float(i) * .0800),
                         -x - .0140), PLATE));
  // The seat its nose goes home in: a collar with a copper ring, which stands open while there is no tank.
  d = near(d, part(max(rodz(p - vec3(-.0160, -.0640, 0.), .0290, .2720, .2960), -rodz(p - vec3(-.0160, -.0640, 0.),
      .0225, .2000, .2860)), STEEL));
  d = near(d, part(ringz(p - vec3(-.0160, -.0640, 0.), .0250, .0030, .2680, .2740), COPPER));
  // The fore grip under the heat shield, which the left hand holds.
  d = near(d, part(slab(p, -.0220, .0220, -.0520, -.0220, .2700, .4200, .0080), RUBBER));
  // The hose, off the back of the receiver, over the top and down behind the shield.
  vec3 h0 = vec3(.0180, .0300, .0300), h1 = vec3(.0420, .1120, .1000), h2 = vec3(.0060, .0280, .2180), b = h0;
  float hose = 9., at = 0.;
  for (int i = 1; i <= 12; i++) {
    float t = float(i) / 12.;
    vec3 q = mix(mix(h0, h1, t), mix(h1, h2, t), t), v = q - b;
    float s = clamp(dot(p - b, v) / dot(v, v), 0., 1.), e = length(p - b - v * s);
    if (e < hose) hose = e, at = (float(i) - 1. + s) / 12.;
    b = q;
  }
  float coil = cos(at * 22. * 6.2832);
  d = near(d, vec2((hose - .0076 - .0011 * smoothstep(-.3, .4, coil)) * .8,
      float(RUBBER) + (coil < -.35 ? DARK : 0.)));
  d = near(d, part(hexz((p - h2).xzy, .0112, -.0080, .0060), BRASS));
  d = near(d, part(slab(p, .0100, .0260, .0240, .0360, .0180, .0420, .0024), PLATE));
  // The pressure dial on its own post, tilted up to the eye.
  vec3 g = p - vec3(-.0010, .0500, .0600);
  g.yz = vec2(.913 * g.y + .407 * g.z, .913 * g.z - .407 * g.y);
  g.xz = vec2(.976 * g.x - .218 * g.z, .976 * g.z + .218 * g.x);
  d = near(d, part(rodz(g, .0150, -.0060, .0100) - .0010, BRASS));
  d.x = max(d.x, -rodz(g, .0126, -.0300, -.0040));
  d = near(d, part(rodz(g, .0130, -.0050, .0000), DIAL));
  d = near(d, part(slab(p, -.0070, .0050, .0260, .0400, .0560, .0720, .0018), PLATE));
  // Behind: a braced shoulder stock.
  d = near(d, part(limb(p, vec3(.0000, .0040, -.0400), vec3(.0000, -.0040, -.2600), .0135), STEEL));
  d = near(d, part(limb(p, vec3(.0000, -.0480, -.0360), vec3(.0000, -.0720, -.2600), .0100), STEEL));
  d = near(d, part(slab(p, -.0170, .0170, -.0980, .0160, -.2900, -.2520, .0070), RUBBER));
#ifdef MOVED
  d = near(d, grip(p + vec3(0., .0180, 0.)));
  d = near(d, part(max(slab(p, -.0070, .0070, -.0900, -.0500, -.0020, .0600, .0040),
                       -slab(p, -.0200, .0200, -.0860, -.0300, .0030, .0560, .0040)), PLATE));
#endif
  return d;
}
