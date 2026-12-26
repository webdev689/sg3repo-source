// Longwatch's magazines, for its big rounds: a deep steel box; the long one deeper still, with a steel sleeve round its
// foot; the light one a slim polymer box, its sides cut away. LONG and OPEN are the kit's: the long one is over .15,
// the light one is open. The rounds show violet in each.
vec2 solid(vec3 p) {
  vec2 d = vec2(9., 0.);
  float x = p.x, ax = abs(x), t = -.0400 - p.y, z = p.z - .1280;
#if OPEN == 1
  // Light: narrower than the well, a raked front, three slots cut through each side that the rounds lie in.
  float b = box(vec3(x, t - .0480, z), vec3(.0130, .0560, .0500), .0030);
  b = max(b, dot(vec2(z - .0500, t - .0700), normalize(vec2(1., .55))));
  float cut = max(abs(cell(t - .0335, .0210)) - .0066, max(abs(z + .0040) - .0330, abs(t - .0650) - .0315));
  d = part(max(b, -max(cut, .0080 - ax)), RUBBER);
  d = near(d, part(max(limb(vec3(ax, cell(t - .0335, .0210), z), vec3(0., 0., -.0360), vec3(0., 0., .0280), .0100),
                       abs(t - .0650) - .0315),
                   COPPER));
  d = near(d, part(box(vec3(x, t - .1030, z + .0060), vec3(.0150, .0045, .0470), .0016), STEEL));
#else
  float n = LONG > .15 ? 5. : 3., L = n * .0240 + (n > 4. ? .0660 : .0420),
        hole = max(abs(z) - .0280, abs(t - .0290 - n * .0120) - n * .0120);
  d = part(max(box(vec3(x, t - L * .5, z), vec3(.0165, L * .5, .0580), .0020), -max(.0112 - ax, hole)), PLATE);
  // Two ribs pressed down each side, before and behind the window.
  d = near(d,
           part(max(length(vec2(ax - .0150, abs(z) - .0430)) - .0044, abs(t - .0290 - n * .0120) - n * .0120), PLATE));
  d = near(d,
           part(max(limb(vec3(ax - .0040, cell(t - .0290, .0240), z), vec3(0., 0., -.0400), vec3(0., 0., .0400), .0104),
                    hole - .0020),
                COPPER));
  if (LONG > .15) {
    // The sleeve round its foot.
    d = near(d, part(box(vec3(x, t - L + .0160, z), vec3(.0205, .0150, .0620), .0024), STEEL));
  }
  d = near(d, part(box(vec3(x, t - L - .0020, z), vec3(.0185, .0050, .0600), .0016), COPPER));
#endif
  // The neck that goes up the well, and its top round.
  d = near(d, part(slab(p, -.0135, .0135, -.0420, -.0220, .0760, .1800, .0016), PLATE));
  return near(d, part(limb(p, vec3(0., -.0180, .0880), vec3(0., -.0180, .1680), .0080), COPPER));
}
