// The Lobber, as the owner approved it: a short fat barrel over a drum of six,
// the receiver to the right of the drum so
// that its back is open to the eye. Aimed, its ladder stands tall and open.
const vec2 FRAME[8] = vec2[8](vec2(.0070, -.0300), vec2(.0070, .0170), vec2(.0140, .0260), vec2(.0290, .0260),
                              vec2(.0370, .0180), vec2(.0370, -.0460), vec2(.0300, -.0560), vec2(.0130, -.0560));
const vec2 NOSE[8] = vec2[8](vec2(-.0330, -.0480), vec2(-.0330, .0100), vec2(-.0150, .0290), vec2(.0210, .0290),
                             vec2(.0340, .0150), vec2(.0340, -.0480), vec2(.0170, -.0660), vec2(-.0170, -.0660));
vec2 solid(vec3 p) {
  vec2 d = vec2(9., 0.);
  float x = p.x, y = p.y, z = p.z, ax = abs(x), l = length(p.xy), a = atan(y, x), bore = rodz(p, .0180, .3000, 1.);
  // Barrel: a fat tube bored right through, steel bands, long flutes that run to the crosshair.
  float tube = rodz(p, .0245, .2900, .6200);
  if (z > .4600 && z < .5500) tube = max(tube, -(length(vec2((fract(a * 8. / 6.2832 + .25) - .5) * l * .7854,
      l - .0262)) - .0048));
  d = near(d, part(max(tube, -bore), STEEL));
  d = near(d, part(min(ringz(p, .0275, .0046, .3080, .3240), ringz(p, .0275, .0046, .4360, .4520)), PLATE));
  // The sleeve under it, which the left hand holds: four broad ribs.
  d = near(d, vec2(slab(p, -.0270, .0270, -.0440, .0060, .3220, .4380, .0080), float(RUBBER) + (abs(cell(z - .3220,
      .0290)) > .0125 ? DARK : 0.)));
  // The muzzle: a thick collar with two rows of ports, an amber ring behind it and a scorched lip.
  float collar = max(ringz(p, .0265, .0066, .5560, .6240), -bore);
  if (z > .5640 && z < .6160) collar = max(collar, .0060 - length(vec2((fract(a * 6. / 6.2832) - .5) * l * 1.0472,
      cell(z - .5640, .0260))));
  d = near(d, part(collar * .9, PLATE));
  d = near(d, part(max(ringz(p, .0272, .0074, .6200, .6360), -bore), HOT));
  d = near(d, part(ringz(p, .0278, .0040, .5420, .5560), AMBER));
  // The rail along its top, the bead at the far end.
  d = near(d, part(slab(p, -.0056, .0056, .0225, .0330, .2900, .5560, .0010), PLATE));
#ifndef AIMED
  d = near(d, part(slab(p, -.0022, .0022, .0300, .0440, .5860, .5940, .0008), PLATE));
  d = near(d, part(length(p - vec3(0., .0460, .5900)) - .0050, CYAN));
#endif
  // The frame ahead of the drum, which the barrel screws into, with its bolts.
  d = near(d, part(max(prism(p, NOSE, .2700, .2960), -bore), STEEL));
  d = near(d, part(length(vec3(x + .0335, abs(y + .0190) - .0170, z - .2830)) - .0038, BRASS));
  // The strap over the drum, broad fins along it.
  d = near(d, part(slab(p, -.0140, .0300, .0190, .0290, .0900, .2800, .0040), PLATE));
  d = near(d, part(max(slab(p, -.0040, .0200, .0270, .0365, .1000, .2600, .0012), abs(cell(z - .1000,
      .0320)) - .0100), STEEL));
  // The receiver, all to the right of the bore. Two grooves run down its shoulder.
  d = near(d, part(prism(p, FRAME, -.0480, .1700), STEEL));
  if (min(abs(z - .0980), abs(z - .0050)) < .0014 && d.x < .0012) d.y += DARK;
  d.x = max(d.x, -slab(p, .0170, .0190, .0230, .0300, -.0400, .0880, .0002));
  d.x = max(d.x, -slab(p, .0245, .0265, .0230, .0300, -.0400, .0880, .0002));
  d = near(d, part(slab(p, .0050, .0110, .0085, .0140, -.0440, .1660, .0010), PLATE));
  d.x = max(d.x, -slab(p, .0000, .0095, -.0140, .0050, .0160, .0900, .0010));
  float hz = fract((z + y * 1.2) * 32.);
  d = near(d, vec2(slab(p, .0070, .0100, -.0125, .0035, .0180, .0880, .0004), float(AMBER) + (hz < .42 ? DARK : 0.)));
  // Under them a cover plate, bolted at its ends.
  d = near(d, part(slab(p, .0040, .0100, -.0450, -.0200, .0040, .1560, .0016), PLATE));
  d = near(d, part(length(p - vec3(.0040, -.0325, .0800 + sign(z - .0800) * .0660)) - .0040, BRASS));
  // Its right side, which the inventory sees: a sunk panel, the same marks, two bolts and a selector.
  d.x = max(d.x, -slab(p, .0345, .0500, -.0300, -.0080, .0000, .1300, .0010));
  d = near(d, vec2(slab(p, .0300, .0358, -.0285, -.0095, .0020, .1280, .0004),
      float(AMBER) + (hz < .42 ? DARK : 0.)));
  d = near(d, part(length(vec3(x - .0370, y - .0060, abs(z - .0650) - .0750)) - .0040, BRASS));
#ifdef AIMED
  // The ladder raised: a block it hinges on with amber pins, two posts, a hook in at the top of each. What would stand
  // up behind the block, between the posts, is cut along the eye's own line: a grenade is lobbed onto what is seen there.
  d.x = max(d.x, y - .0640 + .2836 * (z + .0750));
  d = near(d, part(slab(p, -.0200, .0200, .0235, .0375, .0420, .0580, .0016), PLATE));
  d = near(d, part(slab(vec3(ax, y, z), .0130, .0170, .0275, .0340, .0390, .0440, .0006), AMBER));
  d = near(d, part(slab(vec3(ax, y, z), .0142, .0174, .0355, .0820, .0470, .0510, .0006), STEEL));
  d = near(d, part(slab(vec3(ax, y, z), .0092, .0174, .0800, .0832, .0470, .0510, .0008), STEEL));
#else
  // The ladder, low over the frame at rest.
  vec3 s = p - vec3(.0050, .0290, .2500);
  d = near(d, part(box(s - vec3(0., .0040, 0.), vec3(.0150, .0045, .0080), .0014), PLATE));
  d = near(d, part(box(vec3(abs(s.x) - .0132, s.y - .0240, s.z), vec3(.0028, .0200, .0026), .0007), STEEL));
  d = near(d, part(box(vec3(s.x, s.y - .0170 - .0125 * clamp(floor((s.y - .0170) / .0125 + .5), 0., 2.), s.z),
      vec3(.0125, .0018, .0020), .0004), PLATE));
#endif
  // The range glass, on the strap behind the ladder, tilted to the eye.
  vec3 c = p - vec3(.0060, .0370, .0900);
  c.yz = vec2(c.y * .906 + c.z * .423, c.z * .906 - c.y * .423);
#ifndef AIMED
  d = near(d, part(max(box(c, vec3(.0150, .0092, .0060), .0018), -box(c + vec3(0., 0., .0080), vec3(.0122, .0066,
      .0050), .0006)), PLATE));
  d = near(d, part(box(c + vec3(0., 0., .0006), vec3(.0125, .0070, .0030), .0004), GAUGE));
#endif
  // Behind: the stock.
  d = near(d, part(limb(p, vec3(.0200, -.0010, -.0440), vec3(.0200, -.0060, -.2600), .0130), STEEL));
  d = near(d, part(slab(p, .0040, .0360, -.0760, .0110, -.2900, -.2500, .0070), RUBBER));
#ifdef MOVED
  d = near(d, grip(p - vec3(.0200, -.0180, 0.)));
  d = near(d, part(max(slab(p, .0130, .0270, -.0900, -.0500, -.0020, .0600, .0040),
                       -slab(p, 0., .0400, -.0860, -.0300, .0030, .0560, .0040)), PLATE));
#endif
  return d;
}
