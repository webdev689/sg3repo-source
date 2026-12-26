// Barrage, Dorset's machine gun, as one solid, from the owner's two pictures, but fed from a magazine in the middle of
// its belly, as the owner has it. RAIL 0 has its ladder sight and its carry handle up, RAIL 1 the attachment rail. The
// receiver, flat-sided.
const vec2 BODY[8] = vec2[8](vec2(-.0225, -.0620), vec2(-.0225, -.0300), vec2(-.0225, -.0100), vec2(-.0225, .0060),
                             vec2(.0225, .0060), vec2(.0225, -.0100), vec2(.0225, -.0300), vec2(.0225, -.0620));
// The feed cover over it: a wall, a slanted shoulder, a flat top.
const vec2 COVER[8] = vec2[8](vec2(-.0225, .0050), vec2(-.0225, .0140), vec2(-.0180, .0205), vec2(-.0110, .0246),
                              vec2(.0110, .0246), vec2(.0180, .0205), vec2(.0225, .0140), vec2(.0225, .0050));
// The handguard: flat sides under a vented heat shield.
const vec2 GUARD[8] = vec2[8](vec2(-.0215, -.0290), vec2(-.0235, .0040), vec2(-.0195, .0160), vec2(-.0120, .0225),
                              vec2(.0120, .0225), vec2(.0195, .0160), vec2(.0235, .0040), vec2(.0215, -.0290));
#ifdef INSPECT
// At inventory scale a pixel can span the whole width of a pin. Give the exposed hardware its own relief on
// the right face. The cover, feed, comb and muzzle still sit on the same solids and fittings as in the hand.
vec2 profile(vec3 p, vec2 d) {
  float y = p.y, z = p.z;
  // A ribbed recoil pad, a recessed side panel and a sloping heel below the comb.
  float pad = slab(p, -.0250, .0250, -.0890, .0200, -.2960, -.2680, .0050);
  pad = max(pad, -slab(vec3(p.x, cell(y + .0820, .0260), z), .0180, .0340, -.0045, .0045, -.3000, -.2740, .0020));
  d = near(d, part(pad, RUBBER));
  d = near(d, part(slab(p, -.0240, .0240, -.0820, .0180, -.2700, -.2590, .0020), STEEL));
  float panel = slab(p, .0080, .0270, -.0640, -.0340, -.2420, -.1280, .0060);
  d.x = max(d.x, -panel);
  d = near(d, vec2(slab(p, .0070, .0120, -.0640, -.0380, -.2420, -.1320, .0020), float(RUBBER) + LIGHT * .4));
  d = near(d, part(rodx(p - vec3(0., -.0410, -.1060), .0090, .0170, .0250), STEEL));
  d = near(d, part(slab(p, .0100, .0240, -.0120, .0150, -.2510, -.1400, .0060), RUBBER));
  d = near(d, part(slab(p, .0220, .0260, -.0090, .0030, -.2420, -.1540, .0020), COPPER));
  d = near(d, part(rodz(p + vec3(0., .0040, 0.), .0255, -.0730, -.0440), PLATE));

  // The right side has the ejection port and a recessed bolt face opposite the cocking handle. A single
  // violet strip follows the shoulder of the feed cover, ending at the hinge.
  d.x = max(d.x, -slab(p, .0090, .0340, -.0140, .0090, .0650, .1920, .0050));
  d = near(d, part(slab(p, .0080, .0175, -.0130, .0000, .0870, .1920, .0020), STEEL));
  d = near(d, part(slab(p, .0120, .0195, -.0120, .0000, .0870, .1030, .0020), COPPER));
  d = near(d, part(slab(p, .0160, .0235, .0110, .0190, .0110, .1970, .0015), COPPER));
  d = near(d, part(rodx(p - vec3(0., .0050, -.0140), .0100, .0190, .0300), STEEL));
  d = near(d, part(slab(p, .0190, .0280, -.0030, .0230, .2030, .2250, .0040), STEEL));
  // The selector with its pivot, pins and a rolled seam along the trigger housing.
  d = near(d, part(rodx(p - vec3(0., -.0320, -.0120), .0120, .0290, .0380), STEEL));
  d = near(d, part(bar(p - vec3(.0380, 0., 0.), vec2(-.0120, -.0320), vec2(.0180, -.0220), .0060, .0040), STEEL));
  d = near(d, part(rodx(p - vec3(0., -.0290, .0860), .0085, .0290, .0370), STEEL));
  d.x = max(d.x, -slab(p, .0245, .0370, -.0540, -.0460, -.0400, .1100, .0020));
  d = near(d, part(slab(p, .0160, .0280, -.0840, -.0730, .0630, .1490, .0020), STEEL));

  // Raised heat shield over three open vents. The lower moulding wraps the gas tube with a long inset.
  d = near(d, part(slab(p, -.0240, .0240, .0080, .0300, .2240, .4700, .0050), PLATE));
  float slot = max(box(vec3(p.x - .0210, y - .0100, cell(z - .2380, .0740)), vec3(.0090, .0110, .0210), .0040),
                   abs(z - .3490) - .1070);
  d.x = max(d.x, -slot);
  float lower = slab(p, -.0240, .0280, -.0400, -.0040, .2240, .4700, .0050);
  lower = max(lower, (z - y - .4900) * .7071);
  lower = max(lower, -slab(p, .0180, .0380, -.0260, -.0140, .2450, .4380, .0050));
  d = near(d, part(lower, PLATE));
  d = near(d, part(slab(p, .0120, .0300, -.0380, .0250, .2210, .2370, .0040), STEEL));
  // Step in the barrel, regulator and front block.
  d = near(d, part(rodz(p, .0125, .4700, .6100), STEEL));
  d = near(d, part(rodz(p, .0175, .5540, .5680), PLATE));
  d = near(d, part(rodz(p + vec3(0., .0230, 0.), .0145, .5200, .5490), PLATE));
  d = near(d, part(slab(p, -.0190, .0190, -.0370, .0190, .4780, .5160, .0040), STEEL));
  d = near(d, part(rodx(p - vec3(0., -.0180, .4960), .0080, .0170, .0260), PLATE));
#if RAIL == 0
  // The rungs, slide and hood are seen edge on. Widen their sides enough to keep their breaks at 64 pixels.
  d = near(d, part(slab(p, -.0110, .0110, .0250, .0720, -.0150, -.0010, .0020), PLATE));
  d = near(d, part(slab(p, -.0170, .0170, .0460, .0610, -.0240, .0080, .0030), STEEL));
  d = near(d, part(slab(p, -.0140, .0140, .0200, .0380, -.0300, .0190, .0040), STEEL));
  float teeth = max(slab(p, -.0110, .0110, .0240, .0380, .0190, .1300, .0020), abs(cell(z, .0320)) - .0090);
  d = near(d, part(teeth, PLATE));
  d = near(d, part(ringz(p - vec3(0., .0655, .4990), .0152, .0030, -.0100, .0100), STEEL));
  float stalk = slab(p, -.0100, .0100, .0120, .0510, .4810, .5170, .0030);
  d = near(d, part(max(stalk, abs(z - .4990) + .21 * (y - .0190) - .0170), STEEL));
#endif
  return d;
}
#endif
vec2 solid(vec3 p) {
  vec2 d = vec2(9., 0.);
  float x = p.x, y = p.y, z = p.z, ax = abs(x), l = length(p.xy);
  // Receiver, and the thicker plate down each side, whose top is a shelf.
  d = near(d, part(prism(p, BODY, -.0440, .2160), PLATE));
  float sp = slab(vec3(ax, y, z), .0200, .0305, -.0640, -.0130, -.0440, .1140, .0006);
  d = near(d, part(sp, PLATE));
  // The seam where the trigger's housing meets it, two pins and the selector; a sunk panel down each side ahead of the
  // well.
  if (ax > .0290 && abs(y + .0410) < .0013 && d.x < .0012) d.y += DARK;
  d = near(d, part(min(rodx(vec3(ax, y + .0270, z - .0900), .0050, .0250, .0330),
                       rodx(vec3(ax, y + .0520, z - .0520), .0042, .0250, .0325)),
                   STEEL));
  d = near(d, part(min(rodx(p - vec3(0., -.0300, -.0120), .0062, -.0350, -.0250),
                       bar(p + vec3(.0335, 0., 0.), vec2(-.0120, -.0300), vec2(.0120, -.0250), .0026, .0020)),
                   STEEL));
  d.x = max(d.x, -slab(vec3(ax, y, z), .0205, .0400, -.0500, -.0160, .1540, .2060, .0010));
  d = near(d, part(slab(vec3(ax, y, z), .0150, .0222, -.0360, -.0300, .1580, .2020, .0010), PLATE));
  // The magazine's well, its lip flared.
  d = near(d, part(max(min(slab(p, -.0180, .0180, -.0800, -.0600, .0660, .1460, .0014),
                           slab(p, -.0205, .0205, -.0860, -.0780, .0630, .1490, .0014)),
                       -slab(p, -.0125, .0125, -.1000, -.0560, .0720, .1400, .0010)),
                   PLATE));
  // The cover, and the latch block behind it, which slopes down to the stock.
  d = near(d, part(prism(p, COVER, -.0220, .2060), PLATE));
  float sl = dot(p.yz - vec2(.0225, -.0300), normalize(vec2(1., -.60))),
        bk = max(slab(p, -.0225, .0225, -.0100, .0225, -.0480, -.0235, .0010), sl);
  bk = max(bk, -max(max(ax - .0165, -.0020 - sl), max(.0075 - y, y - .0200)));
  d = near(d, part(bk, PLATE));
  // The bolt: a slot along the left side, its handle at the slot's rear.
  d.y += (x < -.0200 && abs(y + .0040) < .0022 && z > .0000 && z < .1160 && d.x < .0012) ? DARK : 0.;
#ifndef AIMED
  d = near(d, part(slab(p, -.0420, -.0220, -.0085, -.0015, .0010, .0150, .0012), STEEL));
#endif
  // A clamp on its left shoulder.
  d = near(d, part(max(slab(p, -.0262, -.0120, .0080, .0245, .0560, .0940, .0010),
                       dot(p.xy - vec2(-.0202, .0225), normalize(vec2(-1., 1.)) + .0012)),
                   STEEL));
  // The hinge in front of the cover.
  d = near(d, part(slab(p, -.0245, .0245, .0060, .0215, .2060, .2240, .0016), STEEL));
#ifndef AIMED
  // One violet line let into the cover's cut shoulder, from end to end, that runs to the crosshair. Aimed, the violet
  // under the sight is alone.
  {
    vec2 q = vec2(ax, y) - vec2(.02055, .01680);
    if (abs(dot(q, vec2(-.5692, .8222))) < .0021 && abs(dot(q, vec2(.8222, .5692))) < .0012 && z > -.0190 &&
        z < .2000 && d.x < .0012)
      d.y = float(COPPER);
  }
#endif
  // Handguard: three broad vents across the heat shield.
  float hg = prism(p, GUARD, .2240, .4700), v = cell(z - .2380, .0740);
#ifndef AIMED
  hg = max(hg, -max(.0110 - y, max(abs(v) - .0165, abs(z - .3490) - .1110)));
#endif
  d = near(d, part(hg, PLATE));
  // Front: gas tube and its regulator, barrel, a stalk with a ring round the post, flash hider.
  d = near(d, part(rodz(p - vec3(0., -.0230, 0.), .0085, .4700, .5250), STEEL));
  d = near(d, part(rodz(p - vec3(0., -.0230, 0.), .0118, .5250, .5420), STEEL));
  d = near(d, part(rodz(p, .0100, .4700, .6100), STEEL));
  d = near(d, part(slab(p, -.0135, .0135, -.0300, .0150, .4840, .5140, .0020), STEEL));
#ifdef INSPECT
  // Three deep flutes and a narrow tip that clears the violet collar of either fitting.
  float cuts = slab(vec3(x, y, cell(z - .5950, .0180)), .0060, .0280, -.0110, .0110, -.0050, .0050, .0020);
  d = near(d, part(max(rodz(p, .0190, .5940, .6470), -cuts), STEEL));
  d = near(d, part(rodz(p, .0110, .6460, .6600), STEEL));
#else
  float hr = abs(cell(z - .6100, .0170));
  d = near(d, vec2(rodz(p, .0132, .6100, .6600), float(STEEL) + (hr < .0030 ? DARK : 0.)));
#endif
#if RAIL == 0
  d = near(d, part(bar(p, vec2(.4990, .0120), vec2(.4990, .0510), .0070, .0095 - .0030 * smoothstep(.0200, .0480, y)),
                   STEEL));
  vec3 f = p - vec3(0., .0655, .4990);
#ifdef AIMED
  d = near(d, part(ringz(f, .0232, .0040, -.0050, .0050), STEEL));
  d = near(d, part(slab(p, -.0044, .0044, .0400, .0655, .4970, .5010, .0002), STEEL));
#else
  d = near(d, part(max(ringz(f, .0152, .0025, -.0050, .0050), f.y - .0170), STEEL));
  d = near(d, part(slab(p, -.0024, .0024, .0500, .0600, .4970, .5010, .0004), STEEL));
#endif
#else
  d = near(d, part(slab(p, -.0060, .0060, .0120, .0215, .4760, .5140, .0014), STEEL));
#endif
#if RAIL == 0
  float rl = slab(p, -.0112, .0112, .0200, .0300, .0080, .2020, .0008);
  rl = max(rl, -max(max(.0256 - y, ax - .0078), abs(cell(z - .0080, .0323)) - .0070));
  d = near(d, part(rl, PLATE));
  // The ladder sight: a foot between two low guards, two slim uprights, open on top, and the slide between them with
  // its notch. Dorset's violet is let in under it.
  d = near(d, part(slab(p, -.0150, .0150, .0230, .0300, -.0200, .0040, .0010), STEEL));
#ifndef AIMED
  float gd = max(slab(vec3(ax, y, z), .0128, .0162, .0230, .0400, -.0200, .0040, .0008),
                 (y - .0400 + abs(z + .0110) - .0050) * .7071);
  d = near(d, part(gd, PLATE));
#endif
  float up = slab(vec3(ax, y, z), .0092, .0122, .0280, .0700, -.0102, -.0062, .0004);
  up = max(up, (y - .0700 + ax - .0104) * .7071);
  d = near(d, vec2(min(up, slab(p, -.0110, .0110, .0290, .0350, -.0102, -.0062, .0004)), float(STEEL)));
  float nt = min(max(ax - .0042, .0600 - y), length(p.xy - vec2(0., .0600)) - .0042);
  float sd = max(slab(p, -.0146, .0146, .0490, .0630, -.0118, -.0046, .0008), -nt);
  d = near(d, part(slab(vec3(ax, y, z), .0130, .0160, .0510, .0610, -.0126, -.0040, .0010), STEEL));
  sd = max(sd, -slab(p, -.0074, .0074, .0506, .0540, -.0130, -.0106, .0002));
  d = near(d, part(sd, PLATE));
  d = near(d, part(slab(p, -.0068, .0068, .0512, .0534, -.0110, -.0090, .0002), COPPER));
  // The carry handle, up: a bent rod from the barrel, a ribbed grip that comes back toward the eye. Aimed, it hangs out
  // to the right, clear of the sight, near enough for its ribs and its steel cap to show.
#ifdef AIMED
  vec3 a = vec3(.0400, .0470, .2150), b = vec3(.0730, .0635, .1400), u = normalize(b - a), el = a - u * .0140;
  float L = length(b - a), h = dot(p - a, u), r = length(p - a - h * u);
  d = near(d, vec2(length(max(vec2(r - .0080, abs(h - L * .5) - L * .5 + .0012), 0.)) - .0012 +
                       min(max(r - .0080, abs(h - L * .5) - L * .5 + .0012), 0.),
                   float(RUBBER) + (abs(cell(h, .0165)) < .0018 ? DARK : 0.)));
  d = near(d, part(max(max(r - .0104, abs(h - L - .0020) - .0030), min(.0056 - r, L - .0010 - h)), STEEL));
#else
  vec3 a = vec3(.0210, .0510, .2150), b = vec3(.0330, .0630, .1450), el = vec3(.0190, .0450, .2340);
#ifdef INSPECT
  a.y += .0090;
  b.y += .0100;
  float rib = abs(cell(z - .1440, .0240));
  float handle = max(limb(p, a, b, .0140), min(-limb(p, a, b, .0115), .0040 - rib));
  d = near(d, vec2(handle, float(RUBBER) + (rib < .0040 ? DARK : 0.)));
  d = near(d, part(rodz(p - b, .0160, -.0160, .0020), STEEL));
#else
  d = near(d, part(limb(p, mix(a, b, 1.03), mix(a, b, 1.06), .0102), STEEL));
  float t = clamp(dot(p - a, b - a) / dot(b - a, b - a), 0., 1.);
  d = near(d, vec2(length(p - mix(a, b, t)) - .0092, float(RUBBER) + (abs(cell(t, .25)) < .03 ? DARK : 0.)));
#endif
#endif
#ifdef INSPECT
  d = near(d, part(min(limb(p, vec3(.0160, .0200, .2400), el, .0080), limb(p, el, a, .0080)), STEEL));
#else
  d = near(d, part(min(limb(p, vec3(.0160, .0200, .2400), el, .0032), limb(p, el, a, .0032)), STEEL));
#endif
#else
  float rl = slab(p, -.0112, .0112, .0200, .0292, -.0220, .2020, .0008);
  rl = max(rl, -max(max(.0250 - y, abs(x) - .0078), abs(cell(z + .0220, .0189)) - .0040));
  d = near(d, part(rl, PLATE));
#endif
  // Behind: the stock, a round comb over a deep butt.
  d = near(d, part(rodz(p - vec3(0., -.0040, 0.), .0225, -.2900, -.0400), RUBBER));
  d = near(d, part(slab(p, -.0190, .0190, -.0800, -.0080, -.2900, -.0800, .0040), RUBBER));
#ifdef INSPECT
  d.x = max(d.x, min((z - y + .0420) * .7071, -.0800 - z));
  d = profile(p, d);
#endif
#ifdef MOVED
#ifdef RIFLE_PROFILE
  // The common grip, keeping the web at the receiver. Deepen the guard to keep daylight around the trigger.
  d = near(d, profileGrip(vec3(p.x, (y + .0640) * .78 - .0460, z * .78)));
  float guard = max(slab(p, -.0090, .0090, -.1180, -.0600, -.0090, .0680, .0080),
                    -slab(p, -.0200, .0200, -.1070, -.0300, .0020, .0590, .0060));
  d = near(d, part(guard, STEEL));
  d = near(d, vec2(bar(p, vec2(.0320, -.0590), vec2(.0220, -.0830), .0070, .0120), float(STEEL) + LIGHT));
#else
  d = near(d, grip(p + vec3(0., .0180, 0.)));
  d = near(d, part(max(slab(p, -.0070, .0070, -.0900, -.0600, -.0020, .0640, .0040),
                       -slab(p, -.0200, .0200, -.0860, -.0300, .0030, .0600, .0040)),
                   PLATE));
  d = near(d, part(bar(p, vec2(.0300, -.0600), vec2(.0220, -.0800), .0024, .0036), STEEL));
#endif
#endif
  return d;
}
