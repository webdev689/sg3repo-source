// The magazine, in the well's own axes: a moulded box that curves forward as it drops. LONG is its length. As its
// inventory picture has it: broad ribs across its front and back, a window down each side with violet rounds in it (the
// long one has a second), and a violet foot on a steel plate. OPEN is the light one: a bare frame with cross struts,
// daylight between them, and a pull under its foot. All of it starts at the top, and is few and big, for a reload shows
// no more than the top third, a few pixels wide.
vec2 solid(vec3 p) {
  float end = .0560 + LONG, t = clamp(-.0560 - p.y, 0., LONG), z = (p.z - .1060 - t * t * .62) / sqrt(1. + t * t * 1.5),
        ax = abs(p.x);
  vec3 q = vec3(p.x, p.y + .0560 + LONG * .5, z);
  vec2 d;
#if OPEN == 1
  d = part(max(box(q, vec3(.0110, LONG * .5, .0330), .0026),
               -max(box(vec3(0., cell(t - .0060, .0285), z), vec3(.0300, .0105, .0215), .0030), .0060 - t)),
           RUBBER);
#else
  float hole = box(vec3(ax - .0110, q.y, z), vec3(.0045, LONG * .5 - .0100, .0125), .0010);
  if (LONG > .15) hole = max(hole, .0060 - abs(t - .1060));
  d = part(max(box(q, vec3(.0110, LONG * .5, .0318), .0026), -hole), RUBBER);
  d = near(d, part(max(box(q, vec3(.0125, LONG * .5, .0345), .0026),
                       max(max(abs(cell(t, .0260)) - .0085, .0150 - abs(z)), .0060 - t)),
                   RUBBER));
  d = near(d,
           part(max(limb(vec3(ax - .0010, cell(t - .0040, .0200), z), vec3(0., 0., -.0140), vec3(0., 0., .0140), .0092),
                    hole - .0030),
                COPPER));
#endif
  vec3 f = vec3(p.x, p.y + end, p.z - .1060 - LONG * LONG * .62);
  d = near(d, part(box(f, vec3(.0140, .0058, .0385), .0018), COPPER));
  d = near(d, part(box(f + vec3(0., .0080, 0.), vec3(.0132, .0028, .0370), .0012), STEEL));
#if OPEN == 1
  d = near(d, part(max(box(f + vec3(0., .0170, 0.), vec3(.0050, .0110, .0190), .0030),
                       -box(f + vec3(0., .0150, 0.), vec3(.0300, .0065, .0125), .0020)),
                   STEEL));
#endif
  return near(d, lips(p));
}
