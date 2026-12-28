// Parallax. The ocular is round. A folding ceramic visor stands proud of
// the square objective hood, on the opposite end of the instrument block.
vec2 parallax(vec3 p) {
  vec3 q = p - vec3(0., .083, 0.);
  vec3 side = vec3(abs(q.x), q.yz);

  // Low rail shoe, split clamps and a through bolt in each jaw.
  vec2 d = part(slab(p, -.017, .017, .027, .041, .016, .129, .002), RUBBER);
  vec3 foot = vec3(side.x, p.y, abs(q.z - .072) - .036);
  d = near(d, part(slab(foot, .012, .024, .026, .043, -.017, .017, .002), STEEL));
  vec3 pin = foot - vec3(0., .035, 0.);
  d = near(d, part(rodx(pin, .006, .022, .026), RUBBER));
  d = near(d, part(hexz(pin.zyx, .0035, .025, .027), STEEL));
  d = near(d, part(slab(p, -.019, .019, .039, .063, .024, .118, .004), PLATE));

  // Rubber eyecup, stepped seal, and a recessed pane. Flats separate
  // the larger focus ring from the narrow cobalt witness band.
  d = near(d, part(rodz(q, .028, -.065, .145), PLATE));
  d = near(d, part(ringz(q, .031, .0035, -.080, -.050), RUBBER));
  d = near(d, part(ringz(q, .0315, .0015, -.081, -.077), STEEL));
  d = near(d, part(ringz(q, .0285, .001, -.076, -.069), AMBER));
  d = near(d, part(rodz(q, .028, -.071, -.064), GLASS));
  d = near(d, part(rodz(q, .035, -.057, -.048), STEEL));
  d = near(d, part(rodz(q, .032, -.048, -.009), RUBBER));
  vec3 focus = q - vec3(0., 0., -.028);
  float ribs = abs(cell(atan(focus.y, focus.x), .19634954));
  d = near(d, part(max(rodz(focus, .0345, -.015, .015), .0345 * (ribs - .059)), PLATE));
  d = near(d, part(rodz(q, .0325, -.010, -.004), AMBER));
  d = near(d, part(slab(side, .030, .035, -.002, .002, -.039, -.013, .001), BRASS));

  // Sealed adjuster with a broad rear face, side wheel and pressure key.
  float block = slab(q, -.037, .037, -.035, .040, .000, .107, .004);
  d = near(d, part(max(block, (side.x + abs(q.y) - .061) * .7071), PLATE));
  d = near(d, part(slab(q, -.022, .022, .037, .045, .012, .074, .003), STEEL));
  d = near(d, part(slab(q, -.009, .009, .040, .046, .061, .069, .001), AMBER));
  vec3 dial = side - vec3(0., .001, .036);
  d = near(d, part(rodx(dial, .020, .033, .042), RUBBER));
  d = near(d, part(rodx(dial, .016, .041, .047), STEEL));
  d = near(d, part(rodx(dial, .012, .046, .048), PLATE));
  d = near(d, part(slab(dial, .047, .049, -.002, .002, -.010, .004, .0006), BRASS));
  d = near(d, part(slab(side, .035, .042, -.015, .021, .068, .096, .003), RUBBER));
  d = near(d, part(slab(side, .041, .044, -.009, .015, .071, .093, .002), AMBER));
  d = near(d, part(slab(side, .043, .045, .009, .013, .074, .090, .001), CYAN));

  // The pale hood has a chamfered lower edge and a deep, black throat.
  float housing = slab(q, -.039, .039, -.033, .034, .105, .232, .004);
  housing = max(housing, (side.x - q.y - .060) * .7071);
  float recess = slab(q, -.032, .032, -.027, .028, .193, .249, .004);
  d = near(d, part(max(housing, -recess), BRASS));
  d = near(d, part(max(slab(q, -.033, .033, -.028, .029, .191, .233, .004),
                       -slab(q, -.029, .029, -.024, .025, .192, .252, .004)), RUBBER));
  d = near(d, part(rodz(q, .024, .191, .198), GLASS));
  d = near(d, part(slab(side, .038, .041, -.010, .017, .108, .129, .002), STEEL));
  d = near(d, part(slab(side, .039, .042, -.005, .011, .109, .124, .001), RUBBER));
  d = near(d, part(slab(side, .038, .040, -.018, -.014, .166, .211, .0007), PLATE));
  d = near(d, part(slab(side, .038, .040, -.018, -.014, .150, .162, .0007), AMBER));

  // Hinge pins anchor the angled sun shield to both sides of the hood.
  vec3 pivot = side - vec3(0., .034, .181);
  d = near(d, part(rodx(pivot, .007, .024, .040), PLATE));
  d = near(d, part(rodx(pivot, .004, .039, .041), STEEL));
  d = near(d, part(bar(q, vec2(.180,.036), vec2(.248,.059), .005, .041), BRASS));
  return near(d, part(bar(q, vec2(.191,.033), vec2(.249,.0526), .002, .039), RUBBER));
}

// In hand, keep the shoe three teeth forward and shrink about its rail
// contact. The sight picture and the side portrait use the full-size model.
vec2 solid(vec3 p) {
#if defined(CLOSE) || defined(SIDE)
  return parallax(p);
#else
  const vec3 seat = vec3(0., .027, .072);
  const float scale = .74;
  p.z -= .063;
  vec2 d = parallax(seat + (p - seat) / scale);
  return vec2(d.x * scale, d.y);
#endif
}
