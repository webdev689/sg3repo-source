// The M16 as one solid, from the owner's two pictures. RAIL 0 has its carry handle and iron sight, RAIL 1 the
// attachment rail. The upper's outline over the bolt tube: shoulders drawing in to a flat rail.
const vec2 UPPER[8] = vec2[8](vec2(-.0146, -.0020), vec2(-.0138, .0120), vec2(-.0108, .0182), vec2(-.0108, .0246),
                              vec2(.0108, .0246), vec2(.0108, .0182), vec2(.0138, .0120), vec2(.0146, -.0020));
// The railed handguard: flat sides, slanted shoulders, the top rail.
const vec2 GUARD[8] = vec2[8](vec2(-.0242, -.0130), vec2(-.0242, .0100), vec2(-.0112, .0205), vec2(-.0112, .0270),
                              vec2(.0112, .0270), vec2(.0112, .0205), vec2(.0242, .0100), vec2(.0242, -.0130));
// The butt: a flat top, sloped shoulders, sides that draw in to the foot.
const vec2 BUTT[8] = vec2[8](vec2(-.0110, -.0300), vec2(-.0225, -.0110), vec2(-.0215, .0060), vec2(-.0105, .0180),
                             vec2(.0105, .0180), vec2(.0215, .0060), vec2(.0225, -.0110), vec2(.0110, -.0300));
float ell(vec2 p, float a, float b) { return (length(p / vec2(a, b)) - 1.) * min(a, b); }
#ifdef INSPECT
// In profile the whole stock is visible. The cheek rests on the existing comb,
// with a tapered web down to the ridged pad and a pressed seam along its foot.
vec2 stockSide(vec3 p) {
  float y = p.y, z = p.z;
  float web = slab(p, -.0200, .0200, -.1020, .0060, -.2700, -.0860, .0060);
  web = max(web, ((z + .0860) * .48 - y - .0260) * .90);
  vec2 d = vec2(web, float(RUBBER) + LIGHT * .45);
  vec3 cheek = p - vec3(.0200, 0., 0.);
  d = near(d, part(bar(cheek, vec2(-.2530, -.0830), vec2(-.1160, -.0180), .0075, .0030), RUBBER));
  d = near(d, part(slab(p, .0190, .0270, -.0330, .0080, -.2590, -.1450, .0040), RUBBER));
  d = near(d, part(slab(p, .0260, .0280, -.0190, -.0090, -.2390, -.1630, .0010), COPPER));
  float pad = slab(p, -.0250, .0250, -.1110, .0200, -.2830, -.2630, .0050);
  pad = max(pad, -max(.0210 - p.x, abs(cell(y, .0230)) - .0050));
  d = near(d, part(pad, RUBBER));
  d = near(d, part(rodx(p - vec3(0., -.0790, -.2450), .0090, .0200, .0280), STEEL));
  return near(d, part(rodz(p, .0260, -.0970, -.0840), STEEL));
}

// The right face carries the bolt, its violet insert, a deflector and the
// controls above the trigger. The release sits in a bevelled panel on the well.
vec2 receiverSide(vec3 p) {
  vec2 d = part(slab(p, .0070, .0130, -.0020, .0110, .0650, .1330, .0020), STEEL);
  d = near(d, part(slab(p, .0110, .0140, -.0020, .0110, .0650, .0790, .0010), COPPER));
  d = near(d, part(slab(p, .0130, .0220, -.0150, -.0090, .0440, .1430, .0020), STEEL));
  d = near(d, part(slab(p, .0140, .0260, -.0120, .0160, .0300, .0430, .0040), PLATE));
  d = near(d, part(rodx(p - vec3(0., .0030, -.0090), .0110, .0100, .0220), PLATE));
  d = near(d, part(rodx(p - vec3(0., -.0300, .0000), .0090, .0100, .0150), STEEL));
  vec3 selector = p - vec3(.0180, 0., 0.);
  d = near(d, part(bar(selector, vec2(-.0190, -.0390), vec2(.0020, -.0290), .0045, .0040), STEEL));
  float rim = slab(p, .0130, .0220, -.0670, -.0250, .0710, .1400, .0040);
  rim = max(rim, -slab(p, .0150, .0250, -.0600, -.0320, .0780, .1330, .0030));
  d = near(d, part(rim, PLATE));
  return near(d, part(slab(p, .0140, .0200, -.0490, -.0360, .0810, .1090, .0030), STEEL));
}

// Six broad moulded ribs, a metal end cap, then the sight block,
// barrel step and slotted tip. Keep the muzzle seat clear for either fitting.
vec2 guardSide(vec3 p) {
  vec2 d = part(slab(p, .0160, .0260, -.0200, .0150, .1850, .4270, .0040), RUBBER);
  float rib = cell(p.z - .1860, .0400);
  float cover = box(vec3(p.x - .0280, p.y + .0030, rib), vec3(.0060, .0220, .0120), .0040);
  d = near(d, vec2(max(cover, abs(p.z - .3060) - .1200), float(RUBBER) + LIGHT * .40));
  float lower = slab(p, -.0140, .0140, -.0340, -.0220, .3150, .4450, .0015);
  lower = max(lower, -max(p.y + .0290, abs(cell(p.z, .0260)) - .0050));
  d = near(d, part(lower, PLATE));
  d = near(d, part(slab(p, .0210, .0300, -.0220, .0150, .4290, .4610, .0030), PLATE));
  d = near(d, part(rodx(p - vec3(0., -.0030, .4450), .0080, .0280, .0350), STEEL));
  d = near(d, part(slab(p, -.0140, .0140, -.0240, .0200, .4750, .5290, .0040), PLATE));
  d = near(d, part(rodx(p - vec3(0., -.0040, .4910), .0080, .0120, .0190), STEEL));
  d = near(d, part(rodz(p, .0155, .5520, .5740), STEEL));
  d = near(d, part(rodz(p, .0135, .6660, .6840), PLATE));
  float tip = max(rodz(p, .0165, .6930, .7300), -slab(p, .0050, .0200, -.0050, .0050, .7000, .7240, .0020));
  tip = min(tip, rodz(p, .0122, .7280, .7440));
  return near(d, part(tip, STEEL));
}
#endif
vec2 solid(vec3 p) {
  vec2 d = vec2(9., 0.);
  float x = p.x, y = p.y, z = p.z, ax = abs(x), l = length(p.xy), a = atan(x, y);
  // Upper receiver: the bolt tube, the shoulders and rail over it, a bead of a seam under the rail.
  float up = min(rodz(p, .0162, -.0260, .1500), prism(p, UPPER, -.0240, .1500));
#ifdef INSPECT
  up = max(up, -slab(p, .0060, .0220, -.0070, .0150, .0510, .1390, .0030));
  d = near(stockSide(p), near(receiverSide(p), guardSide(p)));
#endif
  d = near(d, part(up, PLATE));
  if (ax < .0112 && z > .1440 && z < .1500)
    d = near(d, part(slab(p, -.0112, .0112, .0205, .0250, .1440, .1500, .0006), PLATE));

  // Lower receiver: its body, the shelf along the seam, the magazine well with a flared lip.
  d = near(d, part(slab(p, -.0118, .0118, -.0480, -.0120, -.0300, .0700, .0020), PLATE));
  d = near(d, part(slab(p, -.0150, .0150, -.0165, -.0128, -.0300, .1500, .0008), PLATE));
  d = near(d, part(slab(p, -.0148, .0148, -.0760, -.0140, .0640, .1480, .0022), PLATE));
  d = near(d, part(slab(p, -.0172, .0172, -.0800, -.0735, .0620, .1500, .0020), PLATE));
  // On its left: the bolt catch, the fence behind it, the release lever's boss, the pivot pin.
  d = near(d, part(slab(p, -.0205, -.0130, -.0170, -.0040, .0640, .0760, .0014), STEEL));
  d = near(d, vec2(slab(p, -.0192, -.0130, -.0340, -.0180, .0655, .0745, .0012),
                   float(STEEL) + (abs(cell(y, .0052)) < .0011 ? DARK : 0.)));
  d = near(d, part(slab(p, -.0172, -.0130, -.0700, -.0120, .0540, .0590, .0010), PLATE));
  d = near(d, part(min(rodx(p - vec3(0., -.0420, .0820), .0060, -.0190, -.0130),
                       slab(p, -.0190, -.0150, -.0450, -.0390, .0820, .1080, .0012)),
                   STEEL));
  d = near(d, part(rodx(p - vec3(0., -.0215, .1380), .0046, -.0176, -.0130), STEEL));
  d = near(d, part(rodx(p - vec3(0., -.0230, -.0120), .0046, -.0150, -.0100), STEEL));

  // The ring in front of the receiver: a worn ridged cone, a dark gap, the cap the handguard sits in.
  float rg = abs(cell(z - .1500, .0075));
  d = near(d, vec2(conez(p, .0215, .0272, .1500, .1725), float(COPPER) + (rg > .0026 ? DARK : 0.)));
  d = near(d, part(rodz(p, .0215, .1700, .1790), RUBBER));
  // Handguard: flat sides under slanted shoulders, the toothed rail on top, a ribbed cover on the left.
  float hg = prism(p, GUARD, .1780, .4660), tooth = abs(cell(z - .1780, .0288));
  hg = max(hg, -max(max(ax - .02, .0236 - y), max(tooth - .0066, abs(z - .3220) - .1390)));
  d = near(d, part(hg, PLATE));
  float rib = abs(cell(z - .1900, .0320));
  d = near(
      d, vec2(slab(p, -.0288, -.0230, -.0118, .0088, .1900, .4480, .0022), float(RUBBER) + (rib > .0125 ? DARK : 0.)));
  d = near(d, part(slab(p, -.0118, .0118, -.0282, -.0120, .1900, .4480, .0020), RUBBER));

  // Front sight: a frame that leans back to the rail, two ears, the post and its bead; barrel and flash hider beyond.
  d = near(d, part(rodz(p, .0100, .4660, .7000), STEEL));
  d = near(d, part(slab(p, -.0125, .0125, -.0130, .0160, .4780, .5300, .0020), STEEL));
#if RAIL == 0
#ifdef AIMED
  // To the eye behind it: two slim ears that lean out, a crossbar, a post under the bead.
  vec3 f = vec3(ax - max(0., y - .0600) * .25, y, z);
  d = near(d, part(slab(f, .0170, .0262, .0440, .0830, .5080, .5240, .0004), STEEL));
  d = near(d, part(slab(p, -.0250, .0250, .0260, .0480, .5080, .5300, .0010), STEEL));
  d = near(d, part(slab(p, -.0044, .0044, .0460, .0655, .5120, .5190, .0002), STEEL));
#else
#ifdef INSPECT
  float fr = bar(p, vec2(.4650, .0100), vec2(.5120, .0560), .0060, .0056);
  d = near(d, part(slab(p, -.0024, .0024, .0520, .0720, .5150, .5190, .0004), STEEL));
  d = near(d, part(length(p - vec3(0., .0740, .5170)) - .0050, BEAD));
#else
  float fr = bar(p, vec2(.4820, .0140), vec2(.5120, .0560), .0050, .0056);
#endif
  fr = min(fr, bar(p, vec2(.5270, .0140), vec2(.5240, .0560), .0050, .0056));
  d = near(d, part(fr, STEEL));
  d = near(d, part(slab(p, -.0100, .0100, .0480, .0545, .5060, .5290, .0010), STEEL));
  d = near(d, part(slab(vec3(ax, y, z), .0066, .0112, .0520, .0735, .5080, .5270, .0010), STEEL));
#ifndef INSPECT
  d = near(d, part(slab(p, -.0024, .0024, .0520, .0610, .5150, .5190, .0004), STEEL));
  d = near(d, part(length(p - vec3(0., .0632, .5160)) - .0032, BEAD));
#endif
#endif
#else
  // The front sight folded back along the rail, out of the glass's way.
  d = near(d, part(slab(p, -.0056, .0056, .0140, .0215, .4760, .5260, .0014), STEEL));
#endif
#ifndef INSPECT
  d = near(d, part(rodz(p, .0122, .6980, .7440), STEEL));
#endif

#if RAIL == 0
  // Carry handle: a foot clamped to the rail, a front leg, a bar that climbs to the rear, open between.
  d = near(d, part(slab(p, -.0118, .0118, .0225, .0318, -.0020, .1420, .0012), PLATE));
  float top = .0690;
  float hb = max(max(ax - .0098, max(y - top, top - .0112 - y) * .99), max(-z, z - .1440));
  hb = max(hb, (ax - .0098 + y - top + .0026) * .7071);
#ifdef AIMED
  hb = max(hb, y - .0480); // the eye looks along a channel in the handle
#endif
  hb = min(hb, bar(p, vec2(.1385, .0600), vec2(.1330, .0300), .0056, .0098));
  d = near(d, part(hb, PLATE));
  // Its rear end: a pillar whose back leans away as it rises, a head standing a step proud of it, two rounded ears.
  float lean = dot(p.zy - vec2(-.0220, .0300), normalize(vec2(-1., .20)));
  float tw = max(max(lean, z - mix(.0400, .0240, clamp((y - .0320) / .0140, 0., 1.))), max(.0270 - y, y - .0520));
  tw = max(tw, ax - mix(.0132, .0108, clamp((y - .0290) / .0230, 0., 1.)));
#ifdef AIMED
  tw = max(tw, -max(max(ax - .0072, abs(y - .0400) - .0070), -lean - .0014)); // a panel sunk in its back
#endif
  d = near(d, part(tw, PLATE));
  float hd = max(max(ax - .0124, abs(z - .0035) - .0205), max(.0500 - y, y - .0742));
  hd = max(hd, (abs(z - .0035) - .0205 + y - .0742 + .0080) * .7071);
  hd = max(hd, (ax - .0124 + y - .0742 + .0034) * .7071);
#ifdef AIMED
  // Open from end to end, with Dorset's violet let in under the notch.
  hd = max(hd, -max(ax - .0080, .0572 - y));
  hd = max(hd, -slab(p, -.0086, .0086, .0514, .0552, -.0200, -.0156, .0002));
  d = near(d, part(slab(p, -.0078, .0078, .0522, .0544, -.0164, -.0130, .0003), COPPER));
#else
  hd = max(hd, -max(max(ax - .0080, .0572 - y), z - .0140));
#endif
  d = near(d, part(hd, PLATE));
  // The aperture on its leaf, the windage knob on the right, a screw on the left, the clamp's two nuts.
  float ro = length(p.xy - vec2(0., .0655));
#ifdef AIMED
  // To the eye behind it the ring is thinner and its hole wider, its edges bevelled, and nothing stands out at the
  // sides.
  d = near(d, part(max(max(max(ro - .0070, abs(z + .0060) - .0022), .0050 - ro),
                       max((ro - .0070 - z - .0082 + .0012) * .7071, (.0050 - ro - z - .0082 + .0008) * .7071)),
                   STEEL));
#else
  d = near(d, part(max(max(ro - .0068, abs(z + .0060) - .0022), .0030 - ro), STEEL));
#endif
  d = near(d, part(slab(p, -.0050, .0050, .0560, .0600, -.0090, -.0010, .0004), STEEL));
  vec3 q = p - vec3(0., .0625, .0060);
  float kn = abs(fract(atan(q.y, q.z) * 8. / 6.2832) - .5);
#ifndef AIMED
  d = near(d, vec2(rodx(q, .0082, .0126, .0212), float(STEEL) + (kn < .16 ? DARK : 0.)));
  d = near(d, part(rodx(q, .0040, -.0146, -.0110), STEEL));
#endif
  for (int i = 0; i < 2; i++) {
    vec3 k = p - vec3(0., .0272, i == 0 ? .1200 : .0230);
    d = near(d, part(rodx(k, .0066, -.0185, -.0110), STEEL));
  }

#else
  // The attachment rail: a flat top with square slots sunk between two unbroken ribs, whose edges run to the crosshair.
  float rl = slab(p, -.0112, .0112, .0200, .0292, -.0220, .1480, .0008);
  rl = max(rl, -max(max(.0250 - y, abs(x) - .0078), abs(cell(z + .0220, .0189)) - .0040));
  d = near(d, part(rl, PLATE));
  d = near(d, part(slab(p, -.0080, .0080, .0180, .0250, -.0240, .1480, .0006), PLATE));
#endif
  // The end of the receiver, its collar, and the stock behind it, off the screen at rest: a ringed neck, then the
  // butt's flat sides.
  d = near(d, part(slab(p, -.0130, .0130, -.0480, .0160, -.0480, -.0240, .0030), PLATE));
  d = near(d, part(rodz(p, .0242, -.0520, -.0420), STEEL));
  d = near(d, vec2(rodz(p, .0178, -.0980, -.0500), float(RUBBER) + (abs(cell(z, .0105)) < .0022 ? DARK : 0.)));
  d = near(d, part(prism(p, BUTT, -.2700, -.0800), RUBBER));
  d = near(d, part(slab(p, -.0060, .0060, .0150, .0212, -.2700, -.0880, .0014), PLATE));
  d = near(d, part(slab(p, -.0240, .0240, -.0130, .0030, -.2700, -.0980, .0016), RUBBER));
#ifdef MOVED
  // What only a tilt shows: the kit's grip in the right hand, the trigger in its guard.
#ifdef RIFLE_PROFILE
  // Keep daylight under the trigger and a full-width edge on the guard
  // after reduction. Use the kit grip with its original tang in place.
  vec3 sideGrip = p + vec3(0., .0470, .0140);
  sideGrip.yz *= .795;
  sideGrip -= vec3(0., .0470, .0140);
  d = near(d, profileGrip(sideGrip));
  float guard = slab(p, -.0090, .0090, -.0980, -.0440, -.0170, .0730, .0080);
  guard = max(guard, -slab(p, -.0200, .0200, -.0870, -.0340, -.0060, .0630, .0080));
  d = near(d, part(guard, STEEL));
  d = near(d, vec2(bar(p, vec2(.0280, -.0460), vec2(.0120, -.0740), .0065, .0085), float(STEEL) + LIGHT));
#else
  d = near(d, grip(p));
  d = near(d, part(max(slab(p, -.0070, .0070, -.0720, -.0440, -.0020, .0640, .0040),
                       -slab(p, -.0200, .0200, -.0680, -.0300, .0030, .0600, .0040)),
                   PLATE));
  d = near(d, part(bar(p, vec2(.0300, -.0460), vec2(.0220, -.0650), .0024, .0036), STEEL));
#endif
#endif
  return d;
}
