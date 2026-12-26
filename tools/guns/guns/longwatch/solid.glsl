// Longwatch, Dorset's sniper, as one solid, from the owner's picture, without its bipod.
// RAIL 0 has its long scope on a slotted riser, RAIL 1 the attachment rail.
// The upper: one square tube from the butt to the handguard's end, its corners cut.
const vec2 TUBE[8] = vec2[8](vec2(-.0255, -.0230), vec2(-.0255, .0110), vec2(-.0140, .0235), vec2(.0140, .0235),
                             vec2(.0255, .0110), vec2(.0255, -.0230), vec2(.0160, -.0330), vec2(-.0160, -.0330));
// The muzzle brake from above (x, z): an arrowhead, narrow at the front, its wings swept back.
const vec2 BRAKE[8] = vec2[8](vec2(-.0190, .9400), vec2(-.0500, .8500), vec2(-.0500, .7980), vec2(-.0180, .8120),
                              vec2(.0180, .8120), vec2(.0500, .7980), vec2(.0500, .8500), vec2(.0190, .9400));
#ifdef INSPECT
// The silhouette is only six pixels tall across the action. Bring the cheek, cut-outs,
// fasteners and scope fittings up to readable sizes in this view of the same solid.
vec2 furniture(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz);
  float y = p.y, z = p.z;
  // The skeleton stock. A bevelled cheek rest over the rear panel, a rolled heel,
  // a sloping front brace and a locking pin at each end of the bottom bar.
  float cheek = slab(p, -.0310, .0310, -.0120, .0440, -.2650, -.0950, .0070);
  cheek = max(cheek, (z + y + .0920) * .7071);
  float seam = slab(q, .0240, .0360, -.0050, .0170, -.2450, -.1400, .0050);
  vec2 d = part(max(cheek, -seam), RUBBER);
  d = near(d, part(slab(q, .0230, .0270, -.0010, .0100, -.2350, -.1540, .0020), COPPER));
  d = near(d, part(slab(q, .0130, .0270, -.1120, .0200, -.2760, -.2630, .0020), STEEL));
  float notch = abs(cell(y + .1060, .0310));
  d = near(d, vec2(slab(p, -.0300, .0300, -.1210, .0300, -.3110, -.2750, .0080),
                   float(RUBBER) + (notch < .0060 ? DARK : 0.)));
  d = near(d, part(bar(p, vec2(-.1660, -.1030), vec2(-.1170, -.0260), .0140, .0160), PLATE));
  d = near(d, part(slab(p, -.0160, .0160, -.1150, -.0880, -.2680, -.1470, .0050), PLATE));
  d = near(d, part(rodx(vec3(q.x, y + .1010, abs(z + .2090) - .0450), .0085, .0120, .0200), STEEL));

  // Bolt and guide in the right-side recess. The paired bosses sit on separate plates.
  d = near(d, part(slab(q, .0170, .0230, -.0100, .0040, .0880, .1780, .0020), STEEL));
  d = near(d, part(slab(q, .0210, .0240, -.0100, .0030, .1170, .1480, .0010), COPPER));
  d = near(d, part(rodx(vec3(q.x, y + .0050, abs(z - .0570) - .1340), .0090, .0190, .0310), STEEL));
  d = near(d, part(rodx(q - vec3(0., -.0410, -.0210), .0100, .0130, .0260), STEEL));
  d = near(d, part(slab(q, .0190, .0260, -.0550, -.0360, .0870, .1690, .0050), PLATE));
  d = near(d, part(rodx(q - vec3(0., -.0450, .0700), .0090, .0160, .0270), STEEL));
  d = near(d, part(slab(p, -.0240, .0240, -.0750, -.0630, .0520, .1910, .0030), PLATE));
  return d;
}
#endif
vec2 solid(vec3 p) {
  vec2 d = vec2(9., 0.);
  float x = p.x, y = p.y, z = p.z, ax = abs(x);
  // The upper, back to the butt.
  d = near(d, part(prism(p, TUBE, -.2700, .2360), PLATE));
  // The handguard: the same tube a step proud of it, four long slots through each cut corner and each side.
  float hg = prism(p, TUBE, .2360, .5400) - .0010, v = abs(cell(z - .2500, .0930));
#ifdef INSPECT
  float slot = box(vec3(x, abs(y + .0025) - .0140, cell(z - .2400, .0710)), vec3(.0400, .0075, .0220), .0040);
  hg -= .0030;
  hg = max(hg, -max(slot, abs(z - .3880) - .1440));
  d = near(d, part(slab(p, -.0210, .0210, -.0470, -.0290, .2530, .5260, .0040), STEEL));
  d = near(d, part(prism(p, TUBE, .5210, .5400) - .0040, STEEL));
#elif !defined(AIMED)
  float up = abs(dot(vec2(ax, y) - vec2(.01975, .01725), normalize(vec2(-1., 1.)))), lo = abs(y + .0085);
  hg = max(hg, -max(max(min(up, lo) - .0046, v - .0330), .0150 - ax));
#endif
  d = near(d, part(hg, PLATE));
  d = near(d, part(rodz(p, .0125, .2400, .5400), STEEL));
  // The rail along the top, square slots between two unbroken ribs, and the spare sight folded down on its near end.
  float rl = slab(p, -.0112, .0112, .0215, .0310, -.0900, .2220, .0008);
  rl = max(rl, -max(max(.0265 - y, ax - .0076), abs(cell(z + .0900, .0260)) - .0070));
  d = near(d, part(rl, PLATE));
  d = near(d, part(slab(p, -.0140, .0140, .0250, .0385, -.0560, -.0400, .0014), STEEL));
  float fs = slab(p, -.0078, .0078, .0320, .0380, -.0860, -.0500, .0012);
  fs = max(fs, -(length(p.xz - vec2(0., -.0740)) - .0044));
  d = near(d, part(fs, STEEL));
  d = near(d, part(rodx(p - vec3(0., .0335, -.0480), .0040, -.0180, .0180), STEEL));
#ifdef INSPECT
  d.x = max(d.x, -slab(vec3(ax, y, z), .0110, .0330, -.0160, .0080, .0110, .1850, .0050));
  d = near(d, furniture(p));
#else
  // Two sunk panels down each side of the upper, a pin in each.
  d.x = max(d.x, -min(slab(vec3(ax, y, z), .0240, .0400, -.0150, .0060, .0080, .2000, .0008),
                      slab(vec3(ax, y, z), .0240, .0400, -.0150, .0060, -.2300, -.0520, .0008)));
  d = near(d, part(min(rodx(p - vec3(0., -.0045, -.0760), .0052, -.0262, .0262),
                       rodx(p - vec3(0., -.0045, .1750), .0052, 0., .0262)),
                   STEEL));
#endif
  // The bolt's handle on the left panel, which it slides back along: a post and a knob, no taller than the panel.
  {
    vec3 q = p - vec3(0., -.0045, .1400 - pull);
    d = near(d, part(min(rodx(q, .0044, -.0320, -.0200), rodx(q, .0062, -.0375, -.0310)), STEEL));
  }
  // The cap that closes the upper's near end begins at a steel band, a dark line at each edge of it.
  d = near(d, vec2(prism(p, TUBE, -.0320, -.0120) - .0020, float(STEEL) + (abs(z + .0220) > .0092 ? DARK : 0.)));
  // A violet inlay let into it on each cut corner, and one at the butt.
  {
    vec2 c = vec2(ax, y);
    float e = dot(c - vec2(.01975, .01725), normalize(vec2(1.25, 1.15))),
          q = dot(c - vec2(.01975, .01725), normalize(vec2(1.15, -1.25)));
    if (e > -.001 && abs(q) < .0056 && abs(z + .0220) < .0032 && d.x < .0012) d.y = float(COPPER);
  }
#ifndef INSPECT
  if (ax > .0240 && abs(y + .0045) < .0034 && abs(z + .2380) < .0190 && d.x < .0012) d.y = float(COPPER);
#endif
  // A collar where the two meet, in Dorset's violet, two dark seams round it, with the carry handle's hinge on top; the
  // handle lies folded down the right side.
  d = near(
      d, vec2(prism(p, TUBE, .2160, .2400) - .0028, float(COPPER) + (abs(abs(z - .2280) - .0065) < .0013 ? DARK : 0.)));
#ifdef INSPECT
  d = near(d, part(slab(p, -.0100, .0260, .0200, .0310, .2230, .2390, .0020), STEEL));
  // Keep the handle folded down the right side, its foot just clear of the window.
  d = near(d, part(limb(p, vec3(.0270, .0240, .2310), vec3(.0400, -.0870, .2310), .0060), STEEL));
  d = near(d, vec2(limb(p, vec3(.0400, -.0860, .2360), vec3(.0400, -.0870, .1660), .0130),
                   float(RUBBER) + (abs(cell(z, .0240)) < .0055 ? DARK : 0.)));
#else
  d = near(d, part(slab(p, -.0100, .0260, .0230, .0330, .2230, .2390, .0020), STEEL));
  d = near(d, part(min(limb(p, vec3(.0250, .0280, .2310), vec3(.0400, .0120, .2310), .0032),
                       limb(p, vec3(.0400, .0120, .2310), vec3(.0400, -.0880, .2310), .0032)),
                   STEEL));
  d = near(d, vec2(limb(p, vec3(.0400, -.0920, .2360), vec3(.0400, -.0980, .1280), .0098),
                   float(RUBBER) + (abs(cell(z, .0200)) < .0025 ? DARK : 0.)));
#endif
  // The barrel, fluted, and its brake: two chambers blown out to each side.
  float an = atan(x, y), fl = abs(fract(an * 6. / 6.2832) - .5);
  d = near(d, vec2(rodz(p, .0135, .5400, .8050), float(STEEL) + (fl < .16 && z > .5650 && z < .7800 ? DARK : 0.)));
  d = near(d, part(rodz(p, .0160, .5400, .5580), STEEL));
#ifdef INSPECT
  d = near(d, part(rodz(p, .0210, .5400, .5690), STEEL));
#ifdef FITTED_MUZZLE
  // The removable brake comes off to accept the selected part at the muzzle seat.
  d = near(d, part(rodz(p, .0135, .7900, .9400), STEEL));
  d = near(d, part(rodz(p, .0190, .9070, .9360), PLATE));
#else
  d = near(d, part(rodz(p, .0160, .5750, .7700), PLATE));
  float bk = max(poly(p.xz, BRAKE), abs(y) - .0360);
  bk = max(bk, (abs(y) + z - .9510) * .7071);
  float port = abs(abs(z - .8630 - y * .56) - .0290) - .0170;
  bk = max(bk, -max(port, abs(y) - .0230));
  d = near(d, part(bk, PLATE));
  d = near(d, part(rodz(p, .0225, .7750, .8100), STEEL));
#endif
#else
  float bk = max(poly(p.xz, BRAKE), abs(y) - .0270);
  // Its ports open back and out, so the shooter looks into them; a second pair ahead of them opens to the side.
  bk = max(bk, -max(max(abs(y) - .0165, .0225 - ax), min(z - .8340, .0440 - ax)));
  bk = max(bk, -max(max(abs(y) - .0165, .0225 - ax), abs(z - .8640) - .0150));
  d = near(d, part(bk, PLATE));
  d = near(d, part(rodz(p, .0195, .7900, .8140), STEEL));
#endif
  // The lower: a long wedge that deepens to the magazine's well, the trigger's housing behind it.
  float wd = max(slab(p, -.0205, .0205, -.0700, -.0300, .0560, .2300, .0016),
                 dot(p.yz - vec2(-.0700, .1900), normalize(vec2(-1., .90))));
  d = near(d, part(wd, PLATE));
  d = near(d, part(slab(p, -.0165, .0165, -.0520, -.0300, -.0500, .0620, .0020), PLATE));
  d = near(d, part(min(rodx(vec3(ax, y + .0420, z - .0720), .0046, .0190, .0225),
                       rodx(vec3(ax, y + .0420, z + .0100), .0046, .0150, .0190)),
                   STEEL));
#if RAIL == 0
  // The riser under the scope, three slots through it, and the scope: two rings, the tube, a turret with a knob on top
  // and one at the left, the bells.
  float rz = slab(p, -.0125, .0125, .0300, .0500, .0560, .2060, .0016);
  rz = max(rz, -max(abs(y - .0385) - .0048, abs(cell(z - .0620, .0460)) - .0165));
  d = near(d, part(rz, PLATE));
  vec3 s = p - vec3(0., .0780, 0.);
  d = near(d, part(rodz(s, .0142, .0400, .2500), PLATE));
  for (int i = 0; i < 2; i++) {
    float c = i == 0 ? .0760 : .1860;
    d = near(d, part(rodz(s, .0180, c - .0100, c + .0100), STEEL));
    d = near(d, part(slab(p, -.0120, .0120, .0460, .0700, c - .0100, c + .0100, .0010), STEEL));
    d = near(d, part(slab(p, -.0205, .0205, .0750, .0800, c - .0070, c + .0070, .0010), STEEL));
  }
#ifdef INSPECT
  // On the long scope, broad rolled edges, the power ring, a shouldered turret and raised sight clamps.
  float knurl = abs(cell(z + .0050, .0220));
  d = near(d, vec2(rodz(s, .0320, -.0050, .0390), float(RUBBER) + (knurl < .0045 ? DARK : 0.)));
  d = near(d, part(rodz(s, .0340, -.0180, -.0050), COPPER));
  d = near(d, part(conez(s, .0320, .0150, .0390, .0600), PLATE));
  d = near(d, part(rodz(s, .0240, .1040, .1580), PLATE));
  d = near(d, part(rody(s - vec3(0., 0., .1310), .0150, .0180, .0340), PLATE));
  d = near(d, part(rody(s - vec3(0., 0., .1310), .0220, .0330, .0450), STEEL));
  d = near(d, part(rodx(s - vec3(0., 0., .1310), .0130, .0190, .0320), STEEL));
  d = near(d, part(rodx(s - vec3(0., 0., .1310), .0070, .0310, .0350), PLATE));
  d = near(d, part(rodz(vec3(s.xy, abs(z - .1310)), .0230, .0430, .0660), STEEL));
  d = near(d, part(rodx(vec3(x, s.y, abs(z - .1310) - .0550), .0060, .0200, .0270), PLATE));
  d = near(d, part(conez(s, .0142, .0360, .2140, .2790), PLATE));
  d = near(d, part(rodz(s, .0360, .2790, .3230), PLATE));
  d = near(d, part(rodz(s, .0400, .3230, .3370), STEEL));
#else
  d = near(d, part(rodz(s, .0182, .1160, .1460), PLATE));
  d = near(d, vec2(rody(p - vec3(0., .0780, .1310), .0115, .0160, .0335),
                   float(STEEL) + (abs(y - .0990) < .0012 ? DARK : 0.)));
  d = near(d, part(rodx(p - vec3(0., .0780, .1310), .0105, -.0290, -.0160), STEEL));
  // The eyepiece, its ribbed ring, Dorset's violet, the rolled lip and the glass.
  d = near(d, part(conez(s, .0208, .0150, .0300, .0560), PLATE));
  d = near(d, vec2(rodz(s, .0208, -.0040, .0300), float(RUBBER) + (abs(cell(z, .0085)) < .0016 ? DARK : 0.)));
  d = near(d, part(max(rodz(s, .0212, -.0110, -.0030), .0172 - length(s.xy)), STEEL));
  d = near(d, part(ringz(s, .0166, .0011, -.0090, .0000), COPPER));
  d = near(d, part(rodz(s, .0160, -.0050, .0000), GLASS));
  // The front bell.
  d = near(d, part(conez(s, .0142, .0245, .2300, .2850), PLATE));
  d = near(d, part(rodz(s, .0252, .2850, .3300), PLATE));
  d = near(d, part(rodz(s, .0262, .3200, .3340), STEEL));
#endif
#endif
#ifndef INSPECT
  // The skeleton of the butt, and its pad.
  d = near(d, part(slab(p, -.0235, .0235, -.1150, .0220, -.3050, -.2700, .0050), RUBBER));
  float sk = slab(p, -.0110, .0110, -.1120, -.0300, -.2720, -.1400, .0030);
  sk = max(sk, -slab(p, -.0400, .0400, -.0920, -.0200, -.2600, -.1560, .0030));
  d = near(d, part(sk, PLATE));
#endif
#ifdef RIFLE_PROFILE
  // A fuller sleeve on the shared grip. Thicken the bow and its trigger so the opening reads from the side.
  vec3 g = p + vec3(0., .0120, 0.);
  g.z = (g.z + .0190) * .71 - .0190;
  g.y = (g.y + .0420) * .80 - .0420;
  d = near(d, profileGrip(g));
  float bow = slab(p, -.0090, .0090, -.1060, -.0400, -.0120, .0660, .0080);
  bow = max(bow, -slab(p, -.0200, .0200, -.0950, -.0380, -.0020, .0550, .0080));
  d = near(d, part(bow, STEEL));
  d = near(d, vec2(bar(p, vec2(.0330, -.0500), vec2(.0200, -.0800), .0075, .0070), float(STEEL) + LIGHT));
#elif defined(MOVED)
  d = near(d, grip(p + vec3(0., .0120, 0.)));
  d = near(d, part(max(slab(p, -.0070, .0070, -.0840, -.0500, -.0020, .0640, .0040),
                       -slab(p, -.0200, .0200, -.0800, -.0300, .0030, .0600, .0040)),
                   PLATE));
  d = near(d, part(bar(p, vec2(.0300, -.0500), vec2(.0220, -.0740), .0024, .0036), STEEL));
#endif
  return d;
}
