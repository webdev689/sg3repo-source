// Carbon jacket, a broken shoulder and a recessed strip along either
// flank. The first-person sleeve keeps the kit's longer foreshortened fit.
vec2 solid(vec3 p) {
#ifdef SIDE
  const float rear = .736, neck = .743, band = .756, tip = .864;
  const float r = .0168, rim = .0174, core = .0168;
#else
  const float rear = .674, neck = .698, band = .790, tip = 1.260;
  const float r = .0262, rim = .027, core = .019;
#endif
  float lead = mix(neck, band, .40);
  float end = mix(band, tip, .88);
  vec2 d = part(rodz(p, core, rear, neck), STEEL);
  d = near(d, part(rodz(p, rim, neck, lead), PLATE));
  d = near(d, part(rodz(p, rim, lead, band), COPPER));
  vec3 q = vec3(abs(p.x), p.yz);
  float a = mix(band, end, .10), b = mix(band, end, .86);
  float cut = slab(q, r - .003, r + .003, -.0064, .0064, a, b, .002);
  d = near(d, part(max(rodz(p, r, band, tip), -cut), PLATE));
  d = near(d, part(slab(q, r - .004, r - .0016, -.0059, .0059, a, b, .0012), RUBBER));
  d = near(d, part(slab(q, r - .002, r - .001, -.002, .002, mix(a, b, .12), mix(a, b, .53), .0006), STEEL));
  float cap = mix(end, tip, .72);
  d = near(d, part(rodz(p, rim, end, cap), STEEL));
  return near(d, part(rodz(p, rim, cap, tip), RUBBER));
}
