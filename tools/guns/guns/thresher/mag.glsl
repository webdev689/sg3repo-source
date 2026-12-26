// A captive induction spool, its axle parallel to the emitter.
// The charging shoe rides down with the drum under the moving feed.
vec2 solid(vec3 p) {
  float radius = OPEN == 1 ? .043 : (LONG > .15 ? .063 : .055);
  float halfWidth = OPEN == 1 ? .032 : (LONG > .15 ? .048 : .040);
  vec3 q = p - vec3(0., -.122, .113);
  vec3 s = vec3(abs(p.x), p.y, q.z);

  vec2 d = part(slab(s, -.005, .018, -.096, -.021, -.027, .027, .003), PLATE);
  d = near(d, part(slab(s, .015, .021, -.081, -.026, -.018, .018, .002), STEEL));
  d = near(d, part(slab(s, .019, .022, -.079, -.028, -.006, .006, .001), COPPER));
  d = near(d, part(slab(s, .012, .037, -.094, -.053, -.026, .026, .004), RUBBER));
  d = near(d, part(slab(s, .025, .038, -.077, -.066, -.027, .027, .002), STEEL));

  // Two proud rims, a hard inset centre and an interrupted charge ring.
  float z = abs(q.z);
  float r = length(q.xy);
  float angle = atan(q.x, q.y);
  float seam = abs(cell(angle + .30, 1.5707963));
  float bevel = max(r - radius, z - halfWidth);
  bevel = max(bevel, (r + z - radius - halfWidth + .004) * .7071);
  float lip = max(radius - .010 - r, halfWidth - .012 - z);
  d = near(d, part(max(bevel, lip), STEEL));
  d = near(d, part(rodz(q, radius - .002, .009 - halfWidth, halfWidth - .009), RUBBER));
  d = near(d, part(rodz(q, radius - .011, .005 - halfWidth, halfWidth - .005), PLATE));
  float track = max(abs(r - radius * .660) - .0046, z - halfWidth + .003);
  d = near(d, part(max(track, (seam - .596) * r), COPPER));
  d = near(d, part(hexz(q, radius * .325, .002 - halfWidth, halfWidth - .002), STEEL));
  d = near(d, part(rodz(q, .010, -halfWidth, halfWidth), RUBBER));
  d = near(d, part(rodz(q, .006, -halfWidth - .001, halfWidth + .001), COPPER));

  // Breaks in the armour reveal the luminous coils along both flanks.
  float ribs = max(max(abs(r - radius + .003) - .002, z - halfWidth + .016),
                    (abs(cell(angle, .78539816)) - .326) * r);
  d = near(d, part(max(ribs, .022 - abs(q.y)), PLATE));
  float core = max(r - radius + .0004, z - halfWidth + .018);
  float bands = OPEN == 1 ? abs(q.y) - .005 : abs(abs(q.y) - .011) - .005;
  if (LONG > .15) bands = min(bands, abs(q.y) - .003);
  d = near(d, part(max(core, bands), COPPER));
  return d;
}
