// Sounder. A broad sealed prism with a separate inner pressure ring.
vec2 solid(vec3 p) {
  vec3 q = p - vec3(0., .073, 0.);
  vec3 side = vec3(abs(q.x), q.yz);
  vec2 d = part(slab(p, -.016, .016, .027, .040, .011, .130, .002), RUBBER);
  d = near(d, part(slab(p, -.022, .022, .026, .036, .020, .123, .002), STEEL));
  d = near(d, part(slab(p, -.023, .023, .034, .048, .015, .126, .002), PLATE));
  vec3 screw = vec3(side.x, p.y - .033, abs(p.z - .071) - .041);
  d = near(d, part(rodx(screw, .0065, .019, .025), RUBBER));
  d = near(d, part(rodx(screw, .0041, .024, .026), STEEL));

  // The front shroud steps down twice to the cap. The aperture stays
  // at full width throughout, including behind the rear glass.
  float tube = slab(q, -.028, .028, -.025, .025, .000, .152, .005);
  float lens = slab(q, -.024, .024, -.020, .020, -.028, .168, .005);
  d = near(d, part(max(tube, -lens), RUBBER));
  float cover = slab(q, -.032, .032, -.028, .028, .007, .122, .006);
  cover = max(cover, (q.y + q.z - .139) * .707);
  d = near(d, part(max(cover, -lens), PLATE));
  d = near(d, part(max(slab(q, -.030, .030, -.027, .027, .128, .144, .004), -lens), STEEL));
  d = near(d, part(max(slab(q, -.030, .030, -.026, .026, .120, .127, .002), -lens), AMBER));

  // Rear seal, machine edge, blue fluid channel, and recessed combiner.
  float lip = slab(q, -.034, .034, -.030, .030, -.014, .006, .006);
  float gasket = slab(q, -.029, .029, -.025, .025, -.021, .012, .006);
  d = near(d, part(max(lip, -gasket), PLATE));
  float groove = slab(q, -.026, .026, -.022, .022, -.021, .012, .005);
  d = near(d, part(max(slab(q, -.030, .030, -.026, .026, -.013, .002, .003), -groove), RUBBER));
  d = near(d, part(max(slab(q, -.027, .027, -.023, .023, -.011, .002, .003), -lens), AMBER));
  d = near(d, part(slab(q, -.025, .025, -.021, .021, -.008, -.004, .001), GLASS));
  vec3 pin = vec3(side.x - .029, abs(q.y) - .025, q.z);
  d = near(d, part(rodz(pin, .0027, -.015, -.010), STEEL));
  d = near(d, part(hexz(pin, .0014, -.016, -.014), RUBBER));

  // Reservoir under a raised ivory latch. Readable from both flanks.
  d = near(d, part(slab(side, .030, .034, -.014, .010, .020, .109, .002), RUBBER));
  d = near(d, part(slab(side, .033, .035, -.009, .005, .027, .102, .001), AMBER));
  d = near(d, part(slab(side, .033, .036, -.011, .008, .078, .095, .001), PLATE));
  d = near(d, part(slab(side, .035, .037, -.005, .003, .081, .092, .0008), CYAN));
  d = near(d, part(slab(q, -.021, .021, .026, .032, .018, .058, .002), RUBBER));
  d = near(d, part(slab(q, -.016, .016, .031, .034, .022, .054, .001), BRASS));
  d = near(d, part(slab(side, .030, .034, .012, .020, .019, .053, .001), BRASS));
  vec3 tick = vec3(side.x, side.y, cell(q.z - .059, .008));
  float index = max(slab(tick, .030, .034, .013, .020, -.002, .002, .001), abs(q.z - .079) - .020);
  return near(d, part(index, STEEL));
}
