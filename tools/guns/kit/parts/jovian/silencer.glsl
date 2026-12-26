// Baffled can with a cobalt coolant return under a ceramic jacket.
// SIDE uses the armory length. Both views preserve the joint layout.
#ifdef SIDE
const float CAN_END = .970;
#else
const float CAN_END = 1.260;
#endif
vec2 solid(vec3 p) {
  const float a = .744, b = CAN_END, L = b - a;
  vec3 q = vec3(abs(p.x), p.yz);
  float bound = max(max(q.x - .034, abs(p.y) - .036), max(.719 - p.z, p.z - b));
  if (bound > .003) return part(bound, PLATE);

  // Rear collar seats over the nose. Keep the blue latch visible from above.
  vec2 d = part(rodz(p, .028, .719, a + .120 * L), RUBBER);
  d = near(d, part(rodz(p, .030, .727, a + .022 * L), STEEL));
  d = near(d, part(rodz(p, .0285, a + .024 * L, a + .081 * L), AMBER));
  d = near(d, part(slab(p, -.015, .015, .023, .031, .727, a + .069 * L, .002), PLATE));
  d = near(d, part(slab(p, -.009, .009, .029, .033, .732, a + .042 * L, .001), AMBER));

  // A square lower shell, with the inner sleeve visible in a long slot.
  d = near(d, part(rodz(p, .026, a + .100 * L, b - .034 * L), RUBBER));
  float lower = slab(p, -.028, .028, -.031, .018, a + .093 * L, b - .074 * L, .006);
  lower = max(lower, (q.x - p.y - .050) * .707);
  float slot = slab(q, .020, .035, -.015, .003, a + .191 * L, b - .177 * L, .004);
  d = near(d, part(max(lower, -slot), PLATE));
  d = near(d, part(slab(q, .021, .026, -.012, .000, a + .217 * L, b - .202 * L, .002), AMBER));
  vec3 pin = vec3(q.x, p.y + .006, abs(p.z - (a + .505 * L)) - .364 * L);
  d = near(d, part(rodx(pin, .0046, .026, .029), STEEL));
  d = near(d, part(rodx(pin, .0024, .028, .030), RUBBER));

  float cap = slab(p, -.029, .029, .008, .032, a + .096 * L, b - .075 * L, .004);
  cap = max(cap, (q.x + p.y - .053) * .707);
  d = near(d, part(cap, STEEL));
  d = near(d, part(slab(q, .027, .030, .011, .023, a + .156 * L, a + .565 * L, .001), BRASS));
  for (int i = 0; i < 3; i++) {
    float z = a + (.648 + .072 * float(i)) * L;
    d = near(d, part(slab(q, .027, .030, .012, .023, z, z + .035 * L, .001), RUBBER));
  }

  // Split bands interrupt the long window. The front cap has a recessed iris.
  d = near(d, part(slab(q, .025, .030, -.029, .008, a + .569 * L, a + .646 * L, .002), RUBBER));
  d = near(d, part(slab(q, .028, .031, -.014, .001, a + .588 * L, a + .626 * L, .001), CYAN));
  d = near(d, part(ringz(p, .021, .007, b - .063 * L, b - .025 * L), STEEL));
  d = near(d, part(ringz(p, .019, .006, b - .036 * L, b), RUBBER));
  return near(d, part(ringz(p, .010, .003, b - .036 * L, b - .006 * L), AMBER));
}
