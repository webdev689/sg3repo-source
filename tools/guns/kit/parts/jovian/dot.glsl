// Tide. The glass stands proud of the two pillars, leaving the skyline clear.
vec2 solid(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz);

  // Two jaws, with a raised spine and a release pivot on either side.
  vec2 d = part(slab(p, -.017, .017, .027, .038, .014, .086, .0012), RUBBER);
  d = near(d, part(slab(q, .015, .021, .026, .036, .022, .079, .0015), STEEL));
  d = near(d, part(slab(p, -.023, .023, .035, .044, .017, .083, .002), PLATE));
  d = near(d, part(slab(q, .021, .024, .036, .039, .030, .073, .0007), AMBER));
  d = near(d, part(slab(p, -.022, .022, .042, .046, .022, .071, .0015), RUBBER));
  vec3 axle = q - vec3(0., .034, .027);
  d = near(d, part(rodx(axle, .0056, .017, .024), RUBBER));
  d = near(d, part(rodx(axle, .0039, .023, .025), STEEL));
  d = near(d, part(slab(axle, .024, .026, -.0009, .0009, -.002, .002, .0004), RUBBER));

  // The feet sweep forward to protect the leading edge of the combiner.
  float fin = slab(q, .0208, .027, .039, .080, .043, .079, .002);
  fin = max(fin, (q.y + q.z - .141) * .707);
  fin = max(fin, (q.y - q.z - .029) * .707);
  d = near(d, part(fin, PLATE));
  d = near(d, part(slab(q, .020, .025, .043, .079, .048, .057, .001), RUBBER));
  d = near(d, part(slab(q, .026, .028, .050, .075, .052, .059, .0008), BRASS));
  d = near(d, part(slab(q, .022, .025, .049, .069, .042, .048, .0008), AMBER));
  d = near(d, part(slab(q, .024, .028, .044, .047, .051, .071, .0007), STEEL));
  d = near(d, part(slab(p, -.021, .021, .045, .081, .052, .055, .001), GLASS));

  // Recessed rear switch and its two detents. No light above the sill.
  d = near(d, part(slab(p, -.014, .014, .036, .043, .016, .019, .001), RUBBER));
  d = near(d, part(slab(p, -.007, .007, .037, .042, .014, .018, .001), AMBER));
  d = near(d, part(slab(q, .010, .012, .038, .041, .015, .018, .0006), STEEL));
  vec3 bolt = q - vec3(.018, .0397, 0.);
  d = near(d, part(rodz(bolt, .0026, .016, .019), STEEL));
  return near(d, part(hexz(bolt, .0014, .015, .017), RUBBER));
}
