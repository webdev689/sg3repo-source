// The test gun: plain slabs, to prove that the kit makes a whole gun of one solid. Its look is nobody's design.
vec2 solid(vec3 p) {
  vec2 d = vec2(9., 0.);
  float x = p.x, y = p.y, z = p.z, ax = abs(x), l = length(p.xy);
  // Upper: one long box with cut corners, a seam, a violet band, three slots in the handguard's side, two screws.
  float up = slab(p, -.0195, .0195, -.0210, .0205, -.0300, .3300, .0010);
  up = max(up, (ax + abs(y) - .0325) * .7071);
  up = max(up, -max(max(.0165 - ax, abs(y + .0010) - .0052), abs(abs(z - .2650) - .0220) - .0150));
  d = near(d, vec2(up, float(PLATE) + (abs(y + .0125) < .0008 && z < .1800 ? DARK : 0.)));
  float band = max(slab(p, -.0203, .0203, -.0216, .0208, .1840, .1990, .0006), (ax + abs(y) - .0333) * .7071);
  d = near(d, part(band, COPPER));
  for (int i = 0; i < 2; i++)
    d = near(d, part(rodx(p - vec3(0., -.0040, i == 0 ? .0200 : .1500), .0042, -.0212, .0212), STEEL));
  // The charging handle, on the left, in its slot.
  d = near(d, part(limb(p, vec3(-.0190, .0085, .1660), vec3(-.0330, .0095, .1640), .0042), STEEL));
  // The rail, its whole length: the kit's standard height, so every sight fits.
  float rl = slab(p, -.0112, .0112, .0180, .0292, -.0220, .3200, .0008);
  rl = max(rl, -max(max(.0250 - y, ax - .0200), abs(cell(z + .0220, .0189)) - .0040));
  d = near(d, part(rl, PLATE));
  // Lower and magazine well, one moulding with a flared lip.
  d = near(d, part(slab(p, -.0140, .0140, -.0520, -.0190, -.0300, .0900, .0024), RUBBER));
  d = near(d, part(slab(p, -.0152, .0152, -.0780, -.0180, .0740, .1580, .0024), RUBBER));
  d = near(d, part(slab(p, -.0174, .0174, -.0815, -.0750, .0720, .1600, .0020), RUBBER));
  d = near(d, part(slab(p, -.0180, -.0130, -.0440, -.0300, .0600, .0700, .0014), STEEL));
  // Barrel and hider.
  d = near(d, part(rodz(p, .0088, .3250, .4440), STEEL));
  d = near(d, vec2(rodz(p, .0118, .3980, .4440), float(STEEL) + (abs(cell(z, .0120)) < .0022 ? DARK : 0.)));
#if RAIL == 0
#ifdef AIMED
  // The same sights for the eye right behind them: a thinner ring with a wider hole, bevelled; slim ears in front that
  // lean out; violet let into the foot.
  float foot = slab(p, -.0150, .0150, .0270, .0440, -.0080, .0180, .0008);
  foot = max(foot, -slab(p, -.0086, .0086, .0342, .0382, -.0200, -.0050, .0002));
  d = near(d, part(foot, PLATE));
  d = near(d, part(slab(p, -.0078, .0078, .0350, .0374, -.0060, -.0030, .0003), COPPER));
  d = near(d, part(slab(vec3(ax, y, z), .0104, .0140, .0400, .0745, -.0050, .0090, .0010), STEEL));
  d = near(d, part(slab(p, -.0034, .0034, .0420, .0580, -.0030, .0030, .0004), STEEL));
  float ro = length(p.xy - vec2(0., .0640)), rg = max(max(ro - .0074, abs(z) - .0026), .0053 - ro);
  d = near(
      d, part(max(rg, max((ro - .0074 - z - .0026 + .0012) * .7071, (.0053 - ro - z - .0026 + .0008) * .7071)), STEEL));
  d = near(d, part(slab(p, -.0170, .0170, .0270, .0520, .2820, .3080, .0010), STEEL));
  d = near(
      d, part(slab(vec3(ax - max(0., y - .0580) * .25, y, z), .0110, .0162, .0480, .0760, .2900, .3010, .0004), STEEL));
  d = near(d, part(slab(p, -.0028, .0028, .0500, .0645, .2930, .2980, .0002), STEEL));
#else
  // Folding sights on the rail: a ring between two ears behind, a post and its bead in front.
  d = near(d, part(slab(p, -.0125, .0125, .0270, .0390, -.0080, .0180, .0014), STEEL));
  d = near(d, part(slab(vec3(ax, y, z), .0092, .0124, .0360, .0735, -.0030, .0070, .0010), STEEL));
  float ro = length(p.xy - vec2(0., .0640));
  d = near(d, part(max(max(ro - .0088, abs(z) - .0026), .0046 - ro), STEEL));
  d = near(d, part(slab(p, -.0028, .0028, .0380, .0562, -.0020, .0020, .0004), STEEL));
  d = near(d, part(slab(p, -.0125, .0125, .0270, .0390, .2820, .3080, .0014), STEEL));
  d = near(d, part(slab(vec3(ax, y, z), .0092, .0120, .0360, .0720, .2900, .3010, .0010), STEEL));
  d = near(d, part(slab(p, -.0022, .0022, .0380, .0615, .2930, .2980, .0004), STEEL));
  d = near(d, part(length(p - vec3(0., .0632, .2950)) - .0030, BEAD));
#endif
#endif
  // The stock: a square boom that runs back past the eye.
  d = near(d, part(slab(p, -.0150, .0150, -.0280, .0150, -.2700, -.0280, .0040), RUBBER));
#ifdef MOVED
  d = near(d, grip(p - vec3(0., -.0050, .0130)));
  d = near(d, part(max(slab(p, -.0070, .0070, -.0760, -.0480, .0040, .0760, .0040),
                       -slab(p, -.0200, .0200, -.0715, -.0300, .0090, .0720, .0040)),
                   RUBBER));
  d = near(d, part(bar(p, vec2(.0420, -.0500), vec2(.0340, -.0690), .0024, .0036), STEEL));
  d = near(d, part(slab(p, -.0130, .0130, -.1050, .0150, -.2850, -.2650, .0040), RUBBER));
#endif
  return d;
}
