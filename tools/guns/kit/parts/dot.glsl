// The red dot, milled from one block: in the hand and before the eye it is this one model. Its own axes: the window's
// middle at 0, z 0 at the glass, the rail's top 25.5 mm below.
vec2 solid(vec3 p) {
  p -= vec3(0., .0547, .0600);
  vec2 d = vec2(9., 0.);
  float x = p.x, y = p.y, z = p.z, ax = abs(x);
  // The housing: one outline from its cut top corners down to its foot, where the walls sweep out into the body; the
  // window cut through it.
  float w = .0176 + max(0., -.0040 - y) * .20 + max(0., .0160 - y) * .028, o = max(max(ax - w, y - .0160), -.0234 - y);
  o = max(o, (ax - .0176 + y - .0160 + .0060) * .7071);
  o = max(o, (ax - .0216 - y - .0234 + .0030) * .7071);
  // The window's sill falls toward the eye, and is the deck.
  float deck = -.0126 + min(0., z + .0005) * .16,
        n = max(max(ax - .0148 - max(0., .0130 - y) * .028, y - .0128), (deck - y) * .98);
  n = max(n, (ax - .0148 + y - .0128 + .0040) * .7071);
  // Its back, from the side: upright at the hood, then a straight slope down each wall to the back of the body.
  float back = y > .0040 ? -.0080 : mix(-.0080, -.0205, clamp((.0040 - y) / .0166, 0., 1.));
  float h = max(o, max((back - z) * (y > .0040 || y < -.0126 ? 1. : .8), z - .0120));
  h = max(h, -max(n, -1.));
  // Every edge toward the eye is bevelled, outside and in.
  h = max(h, (o + back - z + .0014) * .66);
  h = max(h, (back - z - n + .0009) * .66);
  // The light's channel, sunk down the middle of the deck.
  h = max(h, -max(max(ax - .0032, abs(y + .0130) - .0032), max(z + .0030, -.0150 - z)));
  // The back: one panel with cut corners, Dorset's violet lying in it.
  float pn = max(max(ax - .0120, abs(y + .0197) - .0019), (ax - .0120 + abs(y + .0197) - .0019 + .0014) * .7071);
  h = max(h, -max(pn, z + .0190));
  d = near(d, part(h * .9, STEEL));
  float v = max(max(ax - .0098, abs(y + .0197) - .0008), abs(z + .0178) - .0014);
  d = near(d, part(v, COPPER));
  d = near(d, part(slab(p, -.0013, .0013, -.0164, -.0150, -.0062, -.0040, .0002), HOT));
  // The mount: a neck, the jaws on the rail, and the wheel that shuts them, either side.
  float c = slab(p, -.0146, .0146, -.0310, -.0232, -.0170, .0200, .0008);
  c = max(c, (ax - .0146 - y - .0310 + .0030) * .7071);
  c = max(c, -slab(p, -.0101, .0101, -.0330, -.0262, -.0300, .0300, .0002));
  d = near(d, part(c, PLATE));
  vec3 q = vec3(ax, y + .0272, z + .0110);
  float k = abs(fract(atan(q.y, q.z) * 10. / 6.2832) - .5);
  d = near(d, vec2(rodx(q, .0036, .0146, .0196), float(STEEL) + (k < .17 ? DARK : 0.)));
  return d;
}
