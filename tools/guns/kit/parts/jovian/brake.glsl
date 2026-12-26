// Two transverse windows. In the held view the jets emerge .174 and
// .078 behind the front face, at x +/- .032 on the bore line.
#ifdef SIDE
const float BRAKE_END = .865;
#else
const float BRAKE_END = 1.075;
#endif
vec2 solid(vec3 p) {
  const float a = .744, b = BRAKE_END, L = b - a;
  vec3 q = vec3(abs(p.xy), p.z);
  float bound = max(max(q.x - .035, q.y - .035), max(.721 - p.z, p.z - b));
  if (bound > .003) return part(bound, PLATE);

  // Low locking collar with a broad over-centre release.
  vec2 d = part(rodz(p, .028, .721, a + .232 * L), RUBBER);
  d = near(d, part(rodz(p, .029, .728, a + .038 * L), STEEL));
  d = near(d, part(rodz(p, .029, a + .058 * L, a + .146 * L), AMBER));
  d = near(d, part(slab(p, -.016, .016, .022, .032, .729, a + .144 * L, .002), PLATE));
  d = near(d, part(slab(p, -.006, .006, .030, .033, .735, a + .078 * L, .001), CYAN));

  float shell = slab(p, -.032, .032, -.031, .031, a + .195 * L, b - .051 * L, .004);
  shell = max(shell, (q.x + q.y - .054) * .707);
  shell = max(shell, .014 - length(p.xy));
  for (int i = 0; i < 2; i++) {
    float z = b - (i == 0 ? .52568 : .23565) * L;
    float port = slab(p, -.040, .040, -.015, .015, z - .102 * L, z + .102 * L, .004);
    shell = max(shell, -port);
    // Each window opens between a pair of raised plates with a dark gutter.
    float rim = slab(q, .016, .033, .013, .028, z - .122 * L, z + .122 * L, .003);
    rim = max(rim, (q.x + q.y - .056) * .707);
    d = near(d, part(max(rim, -port), STEEL));
    d = near(d, part(slab(q, .031, .034, .018, .023, z - .078 * L, z + .078 * L, .001), RUBBER));
    d = near(d, part(slab(p, -.018, .018, .029, .034, z - .096 * L, z + .096 * L, .002), RUBBER));
    d = near(d, part(slab(p, -.010, .010, .033, .035, z - .058 * L, z + .058 * L, .001), AMBER));
  }
  d = near(d, part(shell, PLATE));
  vec3 pin = vec3(q.x, p.y, p.z - (a + .290 * L));
  d = near(d, part(rodx(pin, .007, .030, .033), RUBBER));
  d = near(d, part(rodx(pin, .004, .032, .034), BRASS));
  d = near(d, part(ringz(p, .020, .006, b - .056 * L, b), STEEL));
  return near(d, part(ringz(p, .012, .003, b - .054 * L, b - .006 * L), AMBER));
}
