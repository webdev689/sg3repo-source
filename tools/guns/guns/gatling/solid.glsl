// The Gatling: six barrels that turn in a fixed cradle, the motor behind them, and a slim receiver under a carry
// handle. `pull` is how much of a sixth of a turn the barrels have made.
const vec2 BODY[8] = vec2[8](vec2(-.0225, -.0560), vec2(-.0225, .0040), vec2(-.0150, .0170), vec2(-.0080, .0200),
                             vec2(.0080, .0200), vec2(.0150, .0170), vec2(.0225, .0040), vec2(.0225, -.0560));
vec2 solid(vec3 p) {
  vec2 d = vec2(9., 0.);
  float x = p.x, y = p.y, z = p.z, ax = abs(x), l = length(p.xy);
  // The barrels, about their spindle, and the two plates that clamp them.
  float a = atan(x, y) + pull * 1.0472, f = a - floor(a / 1.0472 + .5) * 1.0472;
  vec2 m = vec2(l * sin(f), l * cos(f) - .0245);
  d = near(d, part(max(rodz(vec3(m, z), .0095, .1180, .6600), -rodz(vec3(m, z), .0058, .6400, .7000)), STEEL));
  d = near(d, part(rodz(p, .0150, .1180, .6300), RUBBER));
  float bite = length(vec2(l * sin(f - sign(f) * .5236), l * cos(f - sign(f) * .5236) - .0415)) - .0085;
  d = near(d, part(max(rodz(p, .0375, .5700, .6000), -bite), PLATE));
  d = near(d, part(max(rodz(p, .0375, .3560, .3760), -bite), PLATE));
  d = near(d, part(max(ringz(p, .0362, .0026, .6000, .6120), -bite), AMBER));
  // The cradle under them, which the left hand holds: a deep tray, open on top.
  d = near(d, part(max(slab(p, -.0350, .0350, -.0450, -.0120, .2200, .4300, .0060), -rodz(p, .0352, .1000, .5000)),
      RUBBER));
  d = near(d, part(max(slab(p, -.0370, .0370, -.0470, -.0060, .4180, .4360, .0030), -rodz(p, .0352, .1000, .5000)),
      PLATE));
  // The motor, slung under the right of them in brass bands, and the block that carries the cradle.
  d = near(d, part(max(slab(p, -.0290, .0290, -.0500, .0060, .1180, .2200, .0040), -rodz(p, .0352, .1000, .5000)),
      PLATE));
  vec3 w = p - vec3(.0330, -.0330, 0.);
  d = near(d, part(rodz(w, .0165, .0700, .2060), STEEL));
  d = near(d, part(min(ringz(w, .0165, .0022, .0900, .0980), ringz(w, .0165, .0022, .1880, .1960)), BRASS));
  // The receiver, a plate down each side with the hazard marks let into it.
  d = near(d, part(prism(p, BODY, -.0440, .1160), PLATE));
  if (abs(z + .0180) < .0014 && d.x < .0012) d.y += DARK;
  d = near(d, part(slab(vec3(ax, y, z), .0180, .0275, -.0480, -.0100, -.0380, .1120, .0012), PLATE));
  d.x = max(d.x, -slab(vec3(ax, y, z), .0250, .0400, -.0400, -.0190, .0040, .0900, .0010));
  float hz = fract((z + y * 1.1) * 26.);
  d = near(d, vec2(slab(vec3(ax, y, z), .0200, .0256, -.0385, -.0205, .0060, .0880, .0004),
                   float(AMBER) + (hz < .45 ? DARK : 0.)));
  d = near(d, part(min(rodx(vec3(ax, y + .0295, z + .0180), .0046, .0250, .0305),
                       rodx(vec3(ax, y + .0295, z - .1010), .0046, .0250, .0305)), BRASS));
  d.x = max(d.x, -slab(vec3(ax, y, z), .0128, .0150, .0150, .0230, -.0100, .1080, .0002));
  d = near(d, part(slab(p, -.0085, .0085, .0150, .0225, -.0420, -.0220, .0016), STEEL));
  // Four cooling ribs across its top, ahead of the counter.
  float rib = max(slab(p, -.0140, .0140, .0180, .0272, .0380, .1130, .0014), abs(cell(z - .0380, .0250)) - .0080);
  d = near(d, part(rib, STEEL));
  // The counter, tilted to the eye: a steel hood round a dark glass, a brass lip under it.
  vec3 c = p - vec3(-.0010, .0260, .0120);
  c.yz = vec2(c.y * .848 + c.z * .530, c.z * .848 - c.y * .530);
  d = near(d, part(max(box(c, vec3(.0135, .0088, .0060), .0018),
                       -box(c + vec3(0., 0., .0080), vec3(.0108, .0062, .0050), .0006)), PLATE));
  d = near(d, part(box(c + vec3(0., 0., .0006), vec3(.0112, .0066, .0030), .0004), GAUGE));
  d = near(d, part(box(c + vec3(0., .0090, .0052), vec3(.0125, .0012, .0014), .0004), BRASS));
  // The carry handle, out over the right shoulder: two legs and a ribbed bar.
  vec3 h0 = vec3(.0270, .0430, .0560), h1 = vec3(.0290, .0430, .1660);
  float t = clamp((z - h0.z) / (h1.z - h0.z), 0., 1.);
  d = near(d, part(min(limb(p, vec3(.0190, .0040, .0420), h0, .0042), limb(p, vec3(.0215, .0050, .1080), h1,
      .0042)), STEEL));
  d = near(d, vec2(limb(p, h0, h1, .0074), float(RUBBER) + (abs(cell(t, .25)) < .03 ? DARK : 0.)));
  // Behind: the buffer, its brass collar and a braced butt.
  d = near(d, part(rodz(p + vec3(0., .0130, 0.), .0150, -.2600, -.0400), RUBBER));
  d = near(d, part(rodz(p + vec3(0., .0130, 0.), .0180, -.0580, -.0420), STEEL));
  d = near(d, part(slab(p, -.0170, .0170, -.0860, .0100, -.2900, -.2480, .0050), RUBBER));
#ifdef MOVED
  d = near(d, grip(p + vec3(0., .0180, 0.)));
  d = near(d, part(max(slab(p, -.0070, .0070, -.0900, -.0560, -.0020, .0600, .0040),
                       -slab(p, -.0200, .0200, -.0860, -.0300, .0030, .0560, .0040)), PLATE));
#endif
  return d;
}
