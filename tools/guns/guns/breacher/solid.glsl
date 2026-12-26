// Dorset Breacher. A flat-sided receiver pinned between the fork of a folding stock, with a slotted heat
// shield over a sliding fore-end. Its two tubes run free almost to the tip. Only the upper one is the bore.
vec2 solid(vec3 p) {
  float x = p.x, ax = abs(x), y = p.y, z = p.z;
  vec3 side = vec3(ax, y, z);
  vec2 d = vec2(9., 0.);

  // Receiver. A narrow flat between two chamfered shoulders continues all the way to the shield.
  float hull = slab(p, -.0188, .0188, -.0410, .0210, -.0460, .1840, .0020);
  hull = max(hull, (ax + y - .0310) * .7071);
  hull = max(hull, (-z + y - .0530) * .7071);
#ifndef AIMED
  // The long opening on the right, thumb catch on the left. A polished strip on the slide travels
  // with the pump, uncovering the dark well behind.
  float slot = slab(side, .0120, .0260, -.0090, .0090, .0240, .1630, .0040);
  hull = max(hull, -slot);
  d = near(d, part(slab(side, .0100, .0130, -.0090, .0090, .0240, .1630, .0020), RUBBER));
  float bolt = slab(side, .0120, .0170, -.0070, .0070, .0810 - pull, .1600 - pull, .0020);
  d = near(d, part(max(bolt, .0250 - z), STEEL));
  d = near(d, part(slab(side, .0160, .0180, -.0050, -.0010, .1060 - pull, .1390 - pull, .0008), COPPER));
  d = near(d, part(slab(p, -.0230, -.0150, -.0120, -.0040, .0900 - pull, .1060 - pull, .0020), STEEL));
  // The square latch lies on the sloped rear face, between the hinge and ghost ring.
  vec3 latch = p - vec3(0., .0115, -.0415);
  latch.yz = turn(.7854) * latch.yz;
  hull = max(hull, -box(latch, vec3(.0115, .0040, .0040), .0014));
  d = near(d, part(box(latch, vec3(.0090, .0025, .0028), .0008), STEEL));
  d = near(d, part(box(vec3(abs(latch.x) - .0055, latch.y, latch.z + .0030),
                       vec3(.0017, .0020, .0010), .0004), RUBBER));
  // Side guards protect the release. The magazine lies almost flush in the flared mouth.
  d = near(d, part(slab(side, .0160, .0200, -.0320, -.0120, .0480, .0540, .0012), PLATE));
  d = near(d, part(rodx(side - vec3(0., -.0220, .0650), .0058, .0170, .0220), STEEL));
  d = near(d, part(rodx(side - vec3(0., -.0220, .1530), .0042, .0170, .0200), STEEL));
  d = near(d, part(slab(p, -.0170, .0170, -.0480, -.0350, .0640, .1650, .0020), PLATE));
  d = near(d, part(slab(p, -.0190, .0190, -.0520, -.0450, .0610, .1680, .0020), STEEL));
  d = near(d, part(slab(p, -.0140, .0140, -.0470, -.0370, -.0390, .0690, .0030), RUBBER));
  // Hinge and latch. The annular recess makes the pin read on both sides.
  vec3 pivot = side - vec3(0., -.0050, -.0260);
  d = near(d, part(rodx(pivot, .0200, .0140, .0240), PLATE));
  d = near(d, part(ringz(pivot.zyx, .0125, .0022, .0230, .0260), STEEL));
  d = near(d, part(hexz(pivot.zyx, .0063, .0230, .0270), STEEL));
  d = near(d, part(rodx(side - vec3(0., -.0170, .0080), .0040, .0180, .0210), STEEL));
  // Two arms with a pressed channel, then a straight run relieved by four holes. Both meet the heel plate.
  vec3 arm = side - vec3(.0170, 0., 0.);
  float fork = bar(arm, vec2(-.0260, -.0050), vec2(-.1510, -.0540), .0150, .0050);
  fork = max(fork, -bar(arm - vec3(.0050, 0., 0.), vec2(-.0530, -.0160), vec2(-.1420, -.0510), .0068, .0020));
  float beam = slab(side, .0120, .0220, -.0680, -.0400, -.2690, -.1450, .0024);
  float hole = length(vec2(cell(z + .2550, .0260), y + .0540)) - .0087;
  beam = max(beam, -max(hole, abs(z + .2030) - .0520));
  d = near(d, part(min(fork, beam), PLATE));
  d = near(d, part(rodx(side - vec3(0., -.0540, -.2630), .0042, .0170, .0230), STEEL));
  vec3 pad = p - vec3(0., -.0790, -.2790);
  pad.yz = turn(.21) * pad.yz;
  d = near(d, part(box(pad, vec3(.0240, .0510, .0130), .0040), PLATE));
  d = near(d, vec2(box(pad + vec3(0., 0., .0140), vec3(.0240, .0510, .0060), .0030),
                   float(RUBBER) + (abs(cell(pad.y, .0160)) < .0025 ? DARK : 0.)));
  d = near(d, part(rodx(vec3(ax, abs(pad.y) - .0375, pad.z), .0040, .0220, .0260), STEEL));

  d = near(d, grip(p));
  float guard = slab(p, -.0060, .0060, -.0750, -.0430, -.0040, .0680, .0090);
  guard = max(guard, -slab(p, -.0150, .0150, -.0700, -.0390, .0020, .0620, .0080));
  d = near(d, part(guard, STEEL));
  d = near(d, part(bar(p, vec2(.0270, -.0450), vec2(.0190, -.0650), .0028, .0040), STEEL));
#endif
  d = near(d, part(hull, PLATE));

  // The rail has two continuous edges. Both sights fold flat for the kit's glass.
  float rail = slab(p, -.0112, .0112, .0180, .0292, -.0230, .1750, .0012);
#ifndef AIMED
  rail = max(rail, -max(max(.0240 - y, ax - .0075), abs(cell(z + .0230, .0220)) - .0054));
#endif
  d = near(d, part(rail, PLATE));

  // The shield's lip stands proud of the receiver. Daylight between the shield and the barrel reads
  // through the long vents. The short bank under the rail is uncovered when the pump is forward.
  float shield = slab(p, -.0210, .0210, -.0360, .0230, .1760, .4830, .0030);
  shield = max(shield, (ax + y - .0360) * .7071);
#ifndef AIMED
  float vent = box(vec3(x, y - .0120, cell(z - .1860, .0410)), vec3(.0320, .0043, .0158), .0032);
  float base = box(vec3(x, abs(y + .0120) - .0080, cell(z - .1820, .0250)), vec3(.0320, .0038, .0090), .0025);
  shield = max(shield, -min(max(vent, abs(z - .3295) - .1435), max(base, abs(z - .2195) - .0375)));
#endif
  d = near(d, part(shield, PLATE));
  d = near(d, part(slab(p, -.0217, .0217, -.0360, .0220, .1750, .1830, .0025), COPPER));
  d = near(d, part(slab(p, -.0120, .0120, .0200, .0250, .1840, .4800, .0014), STEEL));

#ifndef AIMED
  // A scalloped pump with a finger stop at the rear and a flat seat underneath for the optional grip.
  // The carrier slides over the fixed lower tube. The laser stays on the shield.
  vec3 hand = p + vec3(0., 0., pull);
  float rib = abs(cell(hand.z - .2680, .0210));
  float slide = slab(hand, -.0260, .0260, -.0430, .0080, .2580, .4760, .0060);
  slide = max(slide, (hand.z - .4760 - y - .0270) * .7071);
  float groove = max(max(rib - .0032, .0230 - ax), max(abs(hand.z - .3520) - .0840, abs(y + .0180) - .0220));
  d = near(d, part(max(slide, -groove), RUBBER));
  d = near(d, part(slab(hand, -.0270, .0270, -.0460, .0080, .2550, .2660, .0040), RUBBER));
  d = near(d, part(slab(hand, -.0140, .0140, -.0460, -.0400, .3250, .4060, .0015), STEEL));
  d = near(d, part(rodx(vec3(ax, y + .0200, hand.z - .4530), .0040, .0240, .0270), STEEL));
  vec3 lower = p + vec3(0., .0340, 0.);
  d = near(d, part(rodz(lower, .0125, .1860, .6630), RUBBER));
  d = near(d, part(rodz(lower, .0145, .4860, .5110), STEEL));
  d = near(d, part(rodz(lower, .0150, .5160, .5240), STEEL));
  d = near(d, part(rodz(lower, .0130, .6590, .6670), STEEL));
#endif

  // Exposed barrel, stepped choke and counterbore.
  d = near(d, part(rodz(p, .0130, .1800, .6480), STEEL));
  d = near(d, part(ringz(p, .0125, .0040, .6410, .6750), PLATE));
  d = near(d, part(ringz(p, .0120, .0030, .6720, .6940), STEEL));
  d = near(d, part(ringz(p, .0135, .0035, .6470, .6510), STEEL));
#if RAIL == 0
  // Ghost ring over a recessed strip of violet glass. The short blade sits in the middle of the ring.
  float seat = slab(p, -.0148, .0148, .0250, .0475, -.0170, .0310, .0018);
  seat = max(seat, (ax + y - .0570) * .7071);
  seat = max(seat, -slab(p, -.0094, .0094, .0345, .0395, -.0190, -.0130, .0010));
  d = near(d, part(seat, PLATE));
  d = near(d, part(slab(p, -.0075, .0075, .0360, .0380, -.0145, -.0110, .0008), COPPER));
  d = near(d, part(slab(p, -.0065, .0065, .0450, .0540, -.0060, .0050, .0012), STEEL));
  vec3 ring = p - vec3(0., .0640, 0.);
  float r = length(ring.xy);
  float rim = max(max(r - .0135, .0102 - r), abs(z) - .0034);
  rim = max(rim, (abs(r - .01185) - .00165 - z - .0025) * .7071);
  d = near(d, part(rim, STEEL));
#ifndef AIMED
  d = near(d, part(rodx(p - vec3(0., .0360, .0140), .0050, -.0180, .0180), STEEL));
#endif
  d = near(d, part(rodz(p, .0145, .5850, .6180), PLATE));
  float blade = slab(p, -.0060, .0060, .0090, .0640, .5800, .6100, .0010);
  d = near(d, part(slab(p, -.0080, .0080, .0130, .0290, .5780, .6140, .0016), PLATE));
  blade = max(blade, (-z + .5840 + (y - .0280) * .35) * .93);
  d = near(d, part(blade, STEEL));
  d = near(d, part(length(p - vec3(0., .0640, .6000)) - .0047, BEAD));
#else
  d = near(d, part(slab(p, -.0080, .0080, .0110, .0180, .5650, .6160, .0012), STEEL));
#endif
  return d;
}
