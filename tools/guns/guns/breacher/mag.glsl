// A short square cassette. The full-width shoulder is hidden when seated. The extended one has two windows
// and a deeper skirt. The light one is a narrow frame with open ends. All three have the same upper lip.
vec2 solid(vec3 p) {
  vec3 q = vec3(abs(p.x), -.0290 - p.y, p.z - .1150);
  vec2 d = part(box(q - vec3(0., -.0030, 0.), vec3(.0125, .0050, .0420), .0014), PLATE);
  d = near(d, part(limb(p, vec3(0., -.0180, .0830), vec3(0., -.0180, .1470), .0085), COPPER));
#if OPEN == 1
  float body = box(q - vec3(0., .0150, 0.), vec3(.0125, .0170, .0440), .0020);
  float window = box(vec3(q.x, q.y - .0185, abs(q.z) - .0185), vec3(.0200, .0080, .0145), .0015);
  d = near(d, part(max(body, -window), STEEL));
  d = near(d, part(box(q - vec3(0., .0325, 0.), vec3(.0130, .0035, .0450), .0012), RUBBER));
#else
  float h = LONG > .15 ? .0770 : .0430;
  float body = box(q - vec3(0., h * .5 - .0040, 0.), vec3(.0145, h * .5, .0430), .0020);
  float slot = box(q - vec3(.0140, .0210, 0.), vec3(.0055, .0065, .0250), .0026);
  if (LONG > .15)
    slot = min(slot, box(q - vec3(.0140, .0430, 0.), vec3(.0055, .0065, .0250), .0026));
  d = near(d, part(max(body, -slot), RUBBER));
  d = near(d, part(max(slot - .0010, q.x - .0110), COPPER));
  float side = box(vec3(q.x, q.y - h * .5, abs(q.z) - .0330), vec3(.0160, h * .5 - .0040, .0035), .0010);
  d = near(d, part(side, PLATE));
  if (LONG > .15)
    d = near(d, part(box(q - vec3(0., .0600, 0.), vec3(.0170, .0050, .0430), .0014), PLATE));
  d = near(d, part(box(q - vec3(0., h - .0050, 0.), vec3(.0170, .0050, .0450), .0018), STEEL));
#endif
  return d;
}
