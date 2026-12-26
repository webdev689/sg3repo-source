// Side-mounted range light. The front aperture coincides with KIT.grip.lens.
vec2 solid(vec3 p) {
  vec3 q = p - vec3(-.0278, .021, 0.);
  vec2 d = part(slab(q, -.012, .012, -.013, .013, .199, .291, .003), PLATE);
  d = near(d, part(slab(q, .006, .022, -.011, .006, .214, .272, .002), RUBBER));
  d = near(d, part(slab(q, .010, .021, .002, .011, .226, .260, .002), STEEL));

  // Recessed back plate, sealed switch and three raised grip ridges.
  d = near(d, part(slab(q, -.013, .013, -.014, .014, .195, .207, .002), RUBBER));
  d = near(d, part(slab(q, -.008, .008, -.006, .006, .194, .198, .001), STEEL));
  d = near(d, part(slab(q, -.005, .005, -.002, .002, .193, .195, .0007), AMBER));
  float pad = slab(q, -.014, .010, .010, .020, .211, .258, .002);
  d = near(d, part(max(pad, (q.y + q.z - .270) * .707), RUBBER));
  d = near(d, part(slab(q, -.011, .007, .017, .022, .215, .242, .0015), BRASS));
  vec3 ridge = vec3(q.xy, cell(q.z - .218, .007));
  d = near(d, part(max(slab(ridge, -.008, .004, .021, .023, -.001, .001, .0006),
                         abs(q.z - .228) - .010), STEEL));

  // A low side window and a pair of fasteners under the switch.
  d = near(d, part(slab(q, -.014, -.010, -.009, .008, .213, .268, .0015), RUBBER));
  d = near(d, part(slab(q, -.015, -.012, -.005, .004, .225, .255, .0008), AMBER));
  vec3 pin = vec3(q.x, q.y, abs(q.z - .240) - .021);
  d = near(d, part(rodx(pin, .0036, -.015, -.012), STEEL));
  d = near(d, part(rodx(pin, .0016, -.016, -.014), RUBBER));

  // Keep the projecting cap distinct from the softer armour.
  d = near(d, part(slab(q, -.014, .014, -.015, .015, .273, .285, .003), AMBER));
  d = near(d, part(rodz(q, .012, .286, .310), RUBBER));
  d = near(d, part(rodz(q, .013, .292, .301), STEEL));
  d = near(d, part(rodz(q, .0125, .303, .306), CYAN));
  return near(d, part(rodz(q, .006, .308, .3101), HOT));
}
