// The Gatling's drum, in the well's own axes: a round body along the gun, ribbed down its length,
// its back face to the
// eye with a brass hub, and the feed neck that goes up into the receiver.
vec2 solid(vec3 p) {
  vec3 q = p - vec3(0., -.1300, .1060);
  float l = length(q.xy), a = atan(q.x, q.y), g = cell(a, .5236);
  vec2 d = part(box(vec3(p.x, p.y + .0720, q.z), vec3(.0130, .0200, .0300), .0026), PLATE);
  d = near(d, part(rodz(q, .0530, -.0400, .0400), STEEL));
  d = near(d, part(max(rodz(q, .0575, -.0340, .0340), abs(g) * l - .0085), PLATE));
  d = near(d, part(ringz(q, .0530, .0046, -.0480, -.0360), PLATE));
  d = near(d, part(ringz(q, .0530, .0046, .0360, .0480), PLATE));
  d.x = max(d.x, -max(ringz(q, .0320, .0110, -.0600, -.0350), .0070 - abs(cell(a + 1.0472, 2.0944)) * l));
  d = near(d, part(max(ringz(q, .0320, .0100, -.0350, -.0330), .0080 - abs(cell(a + 1.0472, 2.0944)) * l), AMBER));
  d = near(d, part(rodz(q, .0150, -.0500, -.0300), BRASS));
  d = near(d, part(rodz(q, .0075, -.0530, -.0300), STEEL));
  return near(d, lips(p));
}
