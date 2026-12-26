// Horizon, Jovian Syndicate. A jacketed pressure line runs forward from the
// pale rear reservoir, through the selector, into the accumulator ahead of the grip.
vec2 heel(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz);
  vec2 d = part(slab(p, -.024, .024, -.059, .028, -.305, -.035, .005), RUBBER);
  d = near(d, part(slab(p, -.027, .027, -.138, .032, -.314, -.291, .004), RUBBER));
  d = near(d, part(slab(p, -.025, .025, -.133, -.009, -.292, -.268, .003), PLATE));
  d = near(d, part(slab(q, .024, .027, -.026, -.003, -.279, -.247, .002), RUBBER));
  d = near(d, part(rodx(q - vec3(0., -.014, -.262), .010, .025, .029), STEEL));
  d = near(d, part(slab(p, -.028, .028, -.071, -.038, -.242, -.109, .004), RUBBER));
  d = near(d, part(slab(p, -.029, .029, -.073, -.064, -.238, -.112, .002), PLATE));
  d = near(d, part(slab(q, .023, .029, -.003, .011, -.207, -.124, .002), STEEL));
  d = near(d, part(slab(q, .024, .029, -.061, -.046, -.246, -.225, .002), COPPER));
  // Top readout backs onto the pressure selector. Keep it visible below the rear notch.
  float pad = slab(p, -.020, .020, .025, .031, -.281, -.029, .002);
  float coat = float(PLATE);
  if (p.z < -.106 && abs(cell(p.z, .024)) < .004) coat += DARK;
  if (p.z > -.098 && p.z < -.035 && p.y > .030) {
    if (p.x < -.002 && p.x > -.019) coat = float(RUBBER) + DARK;
    if (p.z > -.093 && p.z < -.040 && p.x < -.005 && p.x > -.016) coat = float(AMBER);
    if (p.x > .003 && p.x < .014 && (abs(p.z+.080) < .005 || abs(p.z+.067) < .002)) coat = float(BRASS);
  }
  d = near(d, vec2(pad, coat));
  return d;
}

vec2 manifold(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz);
  vec2 d = part(slab(p, -.022, .022, -.060, .026, -.106, .226, .003), RUBBER);
  d = near(d, part(slab(q, .019, .029, -.056, -.019, -.096, .134, .003), PLATE));
  d = near(d, part(slab(q, .020, .026, -.016, .025, -.115, -.052, .003), RUBBER));
  // A blue handle sits in the dark channel, between a pair of hard stops.
  d = near(d, part(slab(q, .021, .031, -.018, .004, -.058, .124, .003), RUBBER));
  vec3 key = q - vec3(0., 0., .025 - pull);
  d = near(d, part(slab(key, .027, .043, -.014, .001, -.033, .038, .003), COPPER));
  d = near(d, part(rody(key - vec3(.035, 0., -.013), .011, -.013, .006), STEEL));
  d = near(d, part(rody(key - vec3(.035, 0., -.013), .007, .005, .008), RUBBER));
  d = near(d, part(slab(q, .021, .031, -.016, .013, .111, .159, .002), RUBBER));
  d = near(d, part(rodx(q - vec3(0., .012, -.004), .010, .021, .025), STEEL));
  d = near(d, part(rodx(q - vec3(0., .012, -.004), .007, .023, .026), RUBBER));
  // Paired fuel line and registration marks beneath the handle.
  d = near(d, part(slab(q, .027, .032, -.047, -.023, .009, .115, .003), RUBBER));
  d = near(d, part(slab(q, .031, .033, -.040, -.030, .019, .105, .001), COPPER));
  d = near(d, part(slab(q, .027, .030, -.039, -.029, -.077, -.049, .001), BRASS));
  d = near(d, part(slab(q, .027, .030, -.039, -.029, -.043, -.036, .001), BRASS));
  // The accumulator has a square lower shoe and a recessed access door.
  d = near(d, part(slab(p, -.024, .024, -.160, -.048, .065, .228, .005), RUBBER));
  d = near(d, part(slab(p, -.028, .028, -.169, -.142, .064, .231, .004), RUBBER));
  d = near(d, part(slab(p, -.021, .021, -.187, -.162, .105, .215, .004), PLATE));
  float door = slab(q, .021, .028, -.144, -.059, .086, .201, .005);
  door = max(door, -slab(q, .020, .031, -.093, -.081, .117, .162, .003));
  d = near(d, part(door, PLATE));
  return near(d, part(slab(q, .024, .033, -.073, -.053, .078, .163, .003), STEEL));
}

vec2 shroud(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz);
  // The spine steps down toward a shallow extractor channel.
  float shell = slab(p, -.028, .028, -.052, .030, .136, .649, .007);
  float slot = slab(p, -.014, .014, .015, .044, .340, .467, .004);
  float channel = slab(q, .024, .034, -.017, -.010, .258, .506, .001);
  float ribs = max(slab(q, .024, .036, .002, .024, .330, .410, .002), abs(cell(p.z - .330, .020)) - .004);
  vec2 d = part(max(shell, -min(min(slot, channel), ribs)), PLATE);
  d = near(d, part(slab(p, -.023, .023, -.060, -.032, .210, .658, .006), PLATE));
  d = near(d, part(slab(p, -.013, .013, .012, .019, .344, .463, .002), RUBBER));
  float crown = slab(p, -.025, .025, .022, .042, .160, .322, .004);
  crown = max(crown, (p.z + p.y * 3. - .393) * .316);
  d = near(d, part(crown, STEEL));
  d = near(d, part(slab(q, .024, .030, -.052, .024, .137, .151, .002), STEEL));
  d = near(d, part(slab(q, .027, .030, .001, .013, .167, .193, .001), BRASS));
  d = near(d, part(slab(q, .027, .030, .001, .013, .198, .205, .001), BRASS));
  d = near(d, part(slab(q, .027, .030, -.041, -.021, .223, .262, .002), RUBBER));
  d = near(d, part(rodx(q - vec3(0., -.031, .242), .007, .029, .033), STEEL));
  return d;
}

vec2 nozzle(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz);
  float cage = slab(p, -.040, .040, -.026, .026, .479, .690, .004);
  float ports = box(vec3(q.x - .038, p.y, cell(p.z - .481, .068)), vec3(.018, .017, .022), .002);
  float mouth = slab(p, -.023, .023, -.017, .017, .643, .710, .003);
  vec2 d = part(max(cage, -min(ports, mouth)), RUBBER);
  float collar = slab(p, -.035, .035, -.025, .025, .686, .701, .002);
  d = near(d, part(max(collar, -mouth), PLATE));
  d = near(d, part(slab(q, .033, .040, .021, .026, .480, .679, .002), STEEL));
  d = near(d, part(slab(p, -.028, .028, -.056, -.022, .627, .665, .005), RUBBER));
  return near(d, part(slab(p, -.028, .028, .021, .037, .595, .665, .003), RUBBER));
}

vec2 solid(vec3 p) {
  vec2 d = near(heel(p), manifold(p));
  d = near(d, shroud(p));
  d = near(d, nozzle(p));
  d = near(d, sights(p));
#ifdef MOVED
  vec3 h = p + vec3(0., .033, 0.);
#ifdef INSPECT
  h.zy = (h.zy + vec2(.014, .046)) * vec2(.80, .77) - vec2(.014, .046);
#endif
#ifdef RIFLE_PROFILE
  d = near(d, profileGrip(h));
#else
  d = near(d, grip(h));
#endif
  d = near(d, part(slab(p, -.014, .014, -.079, -.051, -.052, .004, .004), RUBBER));
  d = near(d, part(bar(p, vec2(.029, -.056), vec2(.020, -.084), .007, .008), STEEL));
#endif
  return d;
}
